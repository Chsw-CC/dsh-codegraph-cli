// Local smoke test for dsh-codegraph-cli.
// Stubs the DSH host services in ./node_modules and invokes the real local CLI
// for version detection; upgrade execution is intercepted so the test never
// mutates the user's CodeGraph installation.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { cpSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Set up host-service stubs before importing lib/index.js (ESM resolves imports
// statically, so the plugin must be imported dynamically after this step).
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const stubDir = join(root, 'test', 'stubs', 'packages')
const targetDir = join(root, 'node_modules')
if (!existsSync(targetDir)) cpSync(stubDir, targetDir, { recursive: true })
const { apply } = await import('../lib/index.js')

const registered = []
const sections = []
const intercepted = []

function makeSubprocess({ checkOutput = null } = {}) {
  return {
    async resolveExecutable(name) {
      return name
    },
    spawn({ argv, cwd, signal }) {
      const [exe, ...args] = argv
      intercepted.push(args.join(' '))
      if (checkOutput && args[0] === 'upgrade' && args[1] === '--check') {
        const cp = spawn(process.execPath, ['-e', 'process.stdout.write(process.env.CHECK_OUTPUT)'], {
          cwd,
          env: { ...process.env, CHECK_OUTPUT: checkOutput },
          signal
        })
        return wrap(cp)
      }
      if (args[0] === 'upgrade' && args[1] !== '--check') {
        const cp = spawn(process.execPath, ['-e', 'process.stdout.write("upgraded")'], { cwd, signal })
        return wrap(cp)
      }
      // Real local `codegraph` CLI for --check / version / status etc.
      const cp = spawn(exe, args, { cwd, shell: true, windowsHide: true, signal })
      return wrap(cp)
    }
  }
}

function wrap(cp) {
  let stdout = ''
  let stderr = ''
  cp.stdout?.on('data', (d) => { stdout += String(d) })
  cp.stderr?.on('data', (d) => { stderr += String(d) })
  const done = new Promise((resolve, reject) => {
    cp.on('error', reject)
    cp.on('close', (code) => resolve({ exitCode: code }))
  })
  return {
    done,
    collected: {
      stdout: { readFrom: () => ({ text: stdout }) },
      stderr: { readFrom: () => ({ text: stderr }) }
    }
  }
}

function makeCtx(sub) {
  const routes = new Map()
  return {
    tools: { register(def) { registered.push(def) } },
    systemPrompt: { section(s) { sections.push(s) } },
    effect(fn) { fn() },
    get(key) {
      if (key === 'subprocess') return sub
      if (key === 'webServer') return {
        register(route) { routes.set(route.path, route.handler) }
      }
      return undefined
    },
    routes,
    on() {},
  }
}

const exec = { signal: new AbortController().signal, agent: { session: { header: { cwd: process.cwd() } } } }

// 1. Default core surface: 13 original (4 core registered) + 2 CLI tools.
{
  const ctx = makeCtx(makeSubprocess())
  apply(ctx, {})
  const names = registered.map((t) => t.name).sort()
  assert.deepEqual(names, [
    'codegraph_cli_status', 'codegraph_cli_update',
    'codegraph_explore', 'codegraph_init', 'codegraph_status', 'codegraph_sync'
  ])
  assert.equal(sections.length, 1)
  assert.equal(sections[0].order, 98)
  assert.ok(registered.every((t) => t.host === 'independent'))
  console.log('PASS 1: core surface registers 4 original tools + 2 CLI tools, guide at order 98, host=independent')
}

// 2. Full surface keeps all 13 original tools + 2 CLI tools.
{
  registered.length = 0
  sections.length = 0
  apply(makeCtx(makeSubprocess()), { surface: 'full' })
  assert.equal(registered.length, 15)
  console.log('PASS 2: full surface registers 15 tools')
}

// 3. Real local CLI detection: bundled=false, installed=true, exact version.
{
  const ctx = makeCtx(makeSubprocess())
  apply(ctx, { checkUpdates: false })
  const tool = registered.find((t) => t.name === 'codegraph_cli_status')
  const result = JSON.parse(await tool.execute({ force: true }, exec))
  assert.equal(result.bundled, false)
  assert.equal(result.installed, true)
  assert.match(result.currentVersion, /^\d+\.\d+\.\d+/)
  assert.equal(result.executable, 'codegraph')
  assert.equal(result.updateAvailable, false)
  console.log(`PASS 3: real CLI detected v${result.currentVersion}, latest v${result.latestVersion}, bundled=false`)
}

// 4. Update detection when CLI reports an older version.
{
  registered.length = 0
  sections.length = 0
  const ctx = makeCtx(makeSubprocess({ checkOutput: 'CodeGraph  current v1.6.6  latest v1.6.7' }))
  apply(ctx, { checkUpdates: true })
  const statusTool = registered.find((t) => t.name === 'codegraph_cli_status')
  const info = JSON.parse(await statusTool.execute({ force: true }, exec))
  assert.equal(info.updateAvailable, true)
  assert.equal(info.currentVersion, '1.6.6')
  assert.equal(info.latestVersion, '1.6.7')
  // Cache notice on codegraph_status output.
  const originalTool = registered.find((t) => t.name === 'codegraph_status')
  const statusOutput = await originalTool.execute({}, exec)
  assert.match(statusOutput, /CodeGraph CLI update available: v1\.6\.6 → v1\.6\.7/)
  console.log('PASS 4: outdated CLI detected and surfaced on codegraph_status')
}

// 5. One-click update (intercepted so no real upgrade happens).
{
  registered.length = 0
  sections.length = 0
  intercepted.length = 0
  const sub = makeSubprocess({
    checkOutput: 'CodeGraph  current v1.6.6  latest v1.6.7'
  })
  apply(makeCtx(sub), { checkUpdates: false })
  const updateTool = registered.find((t) => t.name === 'codegraph_cli_update')
  const res = JSON.parse(await updateTool.execute({}, exec))
  assert.equal(res.beforeVersion, '1.6.6')
  assert.equal(res.method, 'codegraph upgrade')
  assert.ok(intercepted.some((line) => line.startsWith('upgrade ')))
  console.log('PASS 5: one-click update invoked codegraph upgrade and returned structured result')
}

// 6. DSH 0.4.x shell fallback uses shell.execute(spec) rather than shell.run.
{
  registered.length = 0
  sections.length = 0
  let called = 0
  const shell04 = {
    resolve: ({ command }) => ({ command }),
    execute: async () => { called++; return { exitCode: 0, stdout: { text: '1.6.7' }, stderr: { text: '' } } }
  }
  const ctx = {
    tools: { register(def) { registered.push(def) } },
    systemPrompt: { section() {} },
    on() {},
    get(key) { return key === 'shell' ? shell04 : undefined }
  }
  apply(ctx, { checkUpdates: false })
  const statusTool = registered.find((t) => t.name === 'codegraph_cli_status')
  const info = JSON.parse(await statusTool.execute({ force: true }, exec))
  assert.equal(info.currentVersion, '1.6.7')
  assert.ok(called > 0)
  console.log('PASS 6: DSH 0.4.x shell.execute fallback works')
}

// 7. Web panel HTTP API: routes register through a LATE-MOUNTED webServer via
// ctx.inject(['webServer'], …) — the Desktop mount order that broke the panel.
{
  registered.length = 0
  sections.length = 0
  const routes = new Map()
  const makeWeb = () => ({ register(route) { routes.set(route.path, route.handler) } })
  let injected = null
  const ctx = {
    tools: { register(def) { registered.push(def) } },
    systemPrompt: { section() {} },
    on() {},
    get(key) { return key === 'subprocess' ? makeSubprocess() : undefined },
    inject(deps, cb) {
      injected = deps
      // Simulate the Desktop reality: webServer is NOT mounted in the plugin's
      // own ctx; the nested inject receives a sub-context where it exists.
      cb({ webServer: makeWeb(), effect(fn) { fn() } })
    }
  }
  apply(ctx, { checkUpdates: false })
  assert.deepEqual(injected, ['webServer'])
  for (const path of ['/status', '/install', '/update', '/uninstall']) {
    assert.ok(routes.has('/api/dsh-codegraph-cli' + path), 'missing route ' + path)
  }
  let body = ''
  const res = {
    statusCode: 0,
    setHeader() {},
    end(chunk) { body += chunk }
  }
  await routes.get('/api/dsh-codegraph-cli/status')({ url: '/api/dsh-codegraph-cli/status?force=1', method: 'GET' }, res)
  const data = JSON.parse(body)
  assert.equal(data.ok, true)
  assert.equal(data.bundled, false)
  assert.equal(data.package, '@colbymchenry/codegraph')
  assert.match(data.currentVersion, /^\d+\.\d+\.\d+/)
  assert.ok(data.commands.install.includes('@colbymchenry/codegraph'))
  console.log('PASS 7: web panel API routes registered via nested ctx.inject and /status answers')
}

// 7b. Fallback: a host without ctx.inject still registers via ctx.get.
{
  registered.length = 0
  sections.length = 0
  const ctx = makeCtx(makeSubprocess())
  apply(ctx, { checkUpdates: false })
  for (const path of ['/status', '/install', '/update', '/uninstall']) {
    assert.ok(ctx.routes.has('/api/dsh-codegraph-cli' + path), 'missing route ' + path)
  }
  console.log('PASS 7b: ctx.get fallback still registers panel routes')
}

console.log('ALL SMOKE TESTS PASSED')
