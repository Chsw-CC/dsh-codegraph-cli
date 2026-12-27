// Render-path smoke test for the browser half (client.js).
// Runs the panel component with a minimal React hook shim (no DOM needed) and
// verifies the slot registrations and the rendered element tree.
import assert from 'node:assert/strict'

let definition = null
globalThis.window = {
  __ModuleLoader__: {
    load(def) { definition = def }
  }
}
Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN' }, configurable: true })

await import('../client.js')

assert.ok(definition, 'client module must call window.__ModuleLoader__.load')
assert.equal(definition.id, 'dsh-codegraph-cli')

const h = (type, props, ...children) => ({
  type,
  props: props || {},
  children: children.flat().filter((c) => c !== null && c !== undefined && c !== false)
})
const React = {
  createElement: h,
  useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}] },
  useEffect() {},
  useCallback(fn) { return fn }
}

const plugin = definition.factory((name) => {
  if (name === 'react') return React
  throw new Error('unexpected require: ' + name)
})

const registrations = []
const slots = {
  inject(key, cb) { cb() },
  register(meta, component) { registrations.push({ meta, component }) }
}
plugin.apply({ slots })

const sidebar = registrations.find((r) => r.meta.name === 'sidebar.panellist')
const main = registrations.find((r) => r.meta.name === 'main')
assert.ok(sidebar, 'sidebar.panellist registration missing')
assert.equal(sidebar.meta.id, 'codegraph-cli')
assert.equal(typeof sidebar.meta.label, 'function')
assert.equal(sidebar.meta.label(), 'CodeGraph CLI')
assert.equal(typeof sidebar.component, 'function')
const icon = sidebar.component({ size: 20, active: false })
assert.equal(icon.type, 'svg')

assert.ok(main, 'main registration missing')
assert.equal(main.meta.key, 'codegraph-cli')
assert.equal(typeof main.component, 'function')

// Render the panel (initial state: loading).
const tree = main.component({})
const textOf = (node) => {
  if (node == null) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join(' ')
  return textOf(node.children)
}
const rendered = textOf(tree)
assert.match(rendered, /CodeGraph CLI 管理/)
assert.match(rendered, /读取状态/)

// Collect interactive controls from the tree.
const buttons = []
const walk = (node) => {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) { node.forEach(walk); return }
  if (node.type === 'button') buttons.push(textOf(node))
  if (node.children) walk(node.children)
}
walk(tree)
assert.ok(buttons.includes('检查更新'), 'missing check button: ' + buttons.join(','))
assert.ok(buttons.includes('安装 CLI'), 'missing install button: ' + buttons.join(','))
console.log('CLIENT SMOKE PASS: slots registered, panel renders, controls:', buttons.join(' / '))
