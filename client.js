/**
 * dsh-codegraph-cli — 浏览器半区面板。
 *
 * 在左侧图标栏注册「CodeGraph CLI」入口，主区提供安装、状态查看、更新检测、
 * 一键升级 / 强制重装、卸载等操作。所有操作都走宿主 HTTP API
 * /api/dsh-codegraph-cli/*，与模型可见的 codegraph_cli_* 工具共用同一套逻辑。
 * 主题颜色全部取自宿主 --dsw-alias-* token，深浅色自动适配。
 */
window.__ModuleLoader__.load({
  id: 'dsh-codegraph-cli',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const useState = React.useState
    const useEffect = React.useEffect
    const useCallback = React.useCallback

    const PANEL_ID = 'codegraph-cli'
    const API = '/api/dsh-codegraph-cli'
    const ZH = typeof navigator !== 'undefined' && String(navigator.language || '').toLowerCase().startsWith('zh')

    const T = ZH ? {
      panel: 'CodeGraph CLI',
      title: 'CodeGraph CLI 管理',
      subtitle: '本插件不内置 CodeGraph，仅调用本机 PATH 上的 CLI',
      bundled: '不内置 CLI',
      installed: '已安装',
      notInstalled: '未安装',
      current: '当前版本',
      latest: '最新版本',
      executable: '可执行文件路径',
      source: '检测方式',
      checkedAt: '检测时间',
      installStatus: '安装状态',
      updateStatus: '更新状态',
      actions: '操作',
      upToDate: '已是最新',
      available: '发现新版本',
      check: '检查更新',
      install: '安装 CLI',
      upgrade: '一键升级',
      reinstall: '强制重装',
      uninstall: '卸载 CLI',
      method: '升级方式',
      auto: '自动（优先 CLI）',
      cli: 'codegraph upgrade',
      npm: 'npm 全局安装',
      commands: '等价命令行',
      output: '命令输出',
      confirmUninstall: '确认卸载本机 CodeGraph CLI？',
      cancel: '取消',
      loading: '读取状态…',
      busy: '执行中…',
      success: '操作完成',
      failed: '操作失败',
      hint: '升级后无需重启 DSH；下次调用会自动使用新版本。',
      pluginVersion: '插件版本',
      unknown: '未知'
    } : {
      panel: 'CodeGraph CLI',
      title: 'CodeGraph CLI Manager',
      subtitle: 'No bundled CodeGraph — this panel manages the local CLI on PATH',
      bundled: 'Not bundled',
      installed: 'Installed',
      notInstalled: 'Not installed',
      current: 'Current version',
      latest: 'Latest version',
      executable: 'Executable',
      source: 'Check source',
      checkedAt: 'Last checked',
      installStatus: 'Install status',
      updateStatus: 'Update status',
      actions: 'Actions',
      upToDate: 'Up to date',
      available: 'Update available',
      check: 'Check for updates',
      install: 'Install CLI',
      upgrade: 'Upgrade',
      reinstall: 'Force reinstall',
      uninstall: 'Uninstall CLI',
      method: 'Upgrade method',
      auto: 'Auto (CLI first)',
      cli: 'codegraph upgrade',
      npm: 'npm global',
      commands: 'Equivalent commands',
      output: 'Command output',
      confirmUninstall: 'Uninstall the local CodeGraph CLI?',
      cancel: 'Cancel',
      loading: 'Loading status…',
      busy: 'Working…',
      success: 'Done',
      failed: 'Failed',
      hint: 'No DSH restart needed after upgrading; the next call uses the new CLI.',
      pluginVersion: 'Plugin version',
      unknown: 'Unknown'
    }

    const STYLES = `
.dsh-cgcl-root{font-family:var(--dsw-font-family);color:var(--dsw-alias-label-primary);padding:24px 28px 40px;max-width:900px;overflow:auto;height:100%;box-sizing:border-box}
.dsh-cgcl-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:18px}
.dsh-cgcl-h1{font-size:20px;font-weight:600;margin:0 0 6px}
.dsh-cgcl-sub{font-size:13px;color:var(--dsw-alias-label-secondary);margin:0}
.dsh-cgcl-badge{display:inline-block;font-size:11px;padding:3px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);white-space:nowrap}
.dsh-cgcl-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:12px;padding:16px 18px;margin-bottom:14px}
.dsh-cgcl-card-title{font-size:13px;font-weight:600;margin:0 0 12px;color:var(--dsw-alias-label-secondary)}
.dsh-cgcl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}
.dsh-cgcl-item{background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:10px 12px}
.dsh-cgcl-label{font-size:11px;color:var(--dsw-alias-label-secondary);margin-bottom:4px}
.dsh-cgcl-value{font-size:14px;font-weight:600;word-break:break-all}
.dsh-cgcl-ok{color:var(--dsw-alias-state-success-primary)}
.dsh-cgcl-warn{color:var(--dsw-alias-state-warn-primary)}
.dsh-cgcl-err{color:var(--dsw-alias-state-error-primary)}
.dsh-cgcl-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.dsh-cgcl-btn{font:inherit;font-size:13px;padding:7px 13px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);cursor:pointer}
.dsh-cgcl-btn:disabled{opacity:0.5;cursor:default}
.dsh-cgcl-btn-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.dsh-cgcl-btn-danger{color:var(--dsw-alias-state-error-primary)}
.dsh-cgcl-select{font:inherit;font-size:13px;padding:7px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsh-cgcl-msg{font-size:13px;margin-top:10px}
.dsh-cgcl-cmd{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:6px;padding:6px 9px;margin:6px 0;white-space:pre-wrap;word-break:break-all}
.dsh-cgcl-pre{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;line-height:1.5;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:10px 12px;max-height:260px;overflow:auto;white-space:pre-wrap;word-break:break-all;margin:0}
.dsh-cgcl-hint{font-size:12px;color:var(--dsw-alias-label-secondary);margin-top:10px}
`

    function Icon() {
      return h('svg', {
        viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none',
        stroke: 'currentColor', 'strokeWidth': 1.8, 'strokeLinecap': 'round', 'strokeLinejoin': 'round',
        'aria-hidden': true
      },
      h('circle', { cx: 6, cy: 6, r: 2.5 }),
      h('circle', { cx: 18, cy: 7, r: 2.5 }),
      h('circle', { cx: 12, cy: 18, r: 2.5 }),
      h('path', { d: 'M8.2 7.3L15.6 7M7.1 8.2L10.7 15.8M16.9 9.2L13.2 15.8' }))
    }

    function Field(props) {
      return h('div', { className: 'dsh-cgcl-item' },
        h('div', { className: 'dsh-cgcl-label' }, props.label),
        h('div', { className: 'dsh-cgcl-value ' + (props.tone || '') }, props.value || T.unknown))
    }

    function Panel() {
      const [status, setStatus] = useState(null)
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState(null)
      const [output, setOutput] = useState('')
      const [method, setMethod] = useState('auto')
      const [confirmUninstall, setConfirmUninstall] = useState(false)

      const loadStatus = useCallback(async (force) => {
        setLoading(true)
        try {
          const res = await fetch(API + '/status' + (force ? '?force=1' : ''), { cache: 'no-store' })
          const data = await res.json()
          if (!res.ok || !data.ok) throw new Error(data.error || 'HTTP ' + res.status)
          setStatus(data)
          setNotice(null)
        } catch (error) {
          setNotice({ ok: false, text: T.failed + ': ' + (error && error.message ? error.message : String(error)) })
        } finally {
          setLoading(false)
        }
      }, [])

      useEffect(() => { loadStatus(false) }, [loadStatus])

      const act = useCallback(async (path, body) => {
        setBusy(true)
        setConfirmUninstall(false)
        try {
          const res = await fetch(API + path, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body || {})
          })
          const data = await res.json()
          setOutput(data.output || '')
          if (!res.ok || data.ok === false) {
            setNotice({ ok: false, text: T.failed + ': ' + (data.error || 'HTTP ' + res.status) })
          } else {
            setNotice({ ok: true, text: data.afterVersion ? `${T.success} → v${data.afterVersion}` : T.success })
          }
          await loadStatus(true)
        } catch (error) {
          setNotice({ ok: false, text: T.failed + ': ' + (error && error.message ? error.message : String(error)) })
        } finally {
          setBusy(false)
        }
      }, [loadStatus])

      const installed = Boolean(status && status.installed)
      const updateAvailable = Boolean(status && status.updateAvailable)
      const commands = (status && status.commands) || {}

      return h('div', { className: 'dsh-cgcl-root' },
        h('style', null, STYLES),
        h('div', { className: 'dsh-cgcl-head' },
          h('div', null,
            h('h1', { className: 'dsh-cgcl-h1' }, T.title),
            h('p', { className: 'dsh-cgcl-sub' }, T.subtitle)),
          h('span', { className: 'dsh-cgcl-badge' }, T.bundled)),

        h('div', { className: 'dsh-cgcl-card' },
          h('div', { className: 'dsh-cgcl-card-title' },
            T.installStatus + (status && status.pluginVersion ? ` · ${T.pluginVersion} v${status.pluginVersion}` : '')),
          loading && !status
            ? h('div', { className: 'dsh-cgcl-sub' }, T.loading)
            : h('div', { className: 'dsh-cgcl-grid' },
              h(Field, { label: T.installStatus, value: status ? (installed ? T.installed : T.notInstalled) : T.unknown, tone: status ? (installed ? 'dsh-cgcl-ok' : 'dsh-cgcl-err') : 'dsh-cgcl-err' }),
              h(Field, { label: 'CLI', value: `${T.current}: ${status && status.currentVersion ? 'v' + status.currentVersion : T.unknown} · ${T.latest}: ${status && status.latestVersion ? 'v' + status.latestVersion : T.unknown}` }),
              h(Field, {
                label: T.updateStatus,
                value: !status ? T.unknown : !installed ? T.notInstalled : updateAvailable ? T.available : T.upToDate,
                tone: !status ? 'dsh-cgcl-err' : updateAvailable ? 'dsh-cgcl-warn' : installed ? 'dsh-cgcl-ok' : 'dsh-cgcl-err'
              }),
              h(Field, { label: T.executable, value: status && status.executable }),
              h(Field, { label: T.source, value: status && status.source }),
              h(Field, { label: T.checkedAt, value: status && status.checkedAtText }))),

        h('div', { className: 'dsh-cgcl-card' },
          h('div', { className: 'dsh-cgcl-card-title' }, T.actions),
          h('div', { className: 'dsh-cgcl-actions' },
            h('button', { className: 'dsh-cgcl-btn', disabled: busy || loading, onClick: () => loadStatus(true) }, T.check),
            !installed
              ? h('button', { className: 'dsh-cgcl-btn dsh-cgcl-btn-primary', disabled: busy, onClick: () => act('/install', {}) }, T.install)
              : h('button', { className: 'dsh-cgcl-btn dsh-cgcl-btn-primary', disabled: busy || !updateAvailable, onClick: () => act('/update', { method }) }, T.upgrade),
            installed
              ? h('button', { className: 'dsh-cgcl-btn', disabled: busy, onClick: () => act('/update', { force: true, method }) }, T.reinstall)
              : null,
            installed && !confirmUninstall
              ? h('button', { className: 'dsh-cgcl-btn dsh-cgcl-btn-danger', disabled: busy, onClick: () => setConfirmUninstall(true) }, T.uninstall)
              : null,
            installed && confirmUninstall
              ? h('span', { key: 'confirm', className: 'dsh-cgcl-actions' },
                h('span', { className: 'dsh-cgcl-msg dsh-cgcl-err' }, T.confirmUninstall),
                h('button', { className: 'dsh-cgcl-btn dsh-cgcl-btn-danger', disabled: busy, onClick: () => act('/uninstall', { confirm: true }) }, T.uninstall),
                h('button', { className: 'dsh-cgcl-btn', disabled: busy, onClick: () => setConfirmUninstall(false) }, T.cancel))
              : null,
            h('select', {
              className: 'dsh-cgcl-select', value: method,
              onChange: (e) => setMethod(e.target.value)
            },
            h('option', { value: 'auto' }, T.auto),
            h('option', { value: 'cli' }, T.cli),
            h('option', { value: 'npm' }, T.npm))),
          notice ? h('div', { className: 'dsh-cgcl-msg ' + (notice.ok ? 'dsh-cgcl-ok' : 'dsh-cgcl-err') }, notice.text) : null,
          h('div', { className: 'dsh-cgcl-hint' }, T.hint)),

        commands.install
          ? h('div', { className: 'dsh-cgcl-card' },
            h('div', { className: 'dsh-cgcl-card-title' }, T.commands),
            Object.keys(commands).map((k) => h('div', { key: k, className: 'dsh-cgcl-cmd' }, commands[k])))
          : null,

        output
          ? h('div', { className: 'dsh-cgcl-card' },
            h('div', { className: 'dsh-cgcl-card-title' }, T.output),
            h('pre', { className: 'dsh-cgcl-pre' }, output))
          : null
      )
    }

    function apply(ctx) {
      const slots = ctx.slots
      slots.inject('sidebar.panellist', () => slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 22,
        label: () => T.panel,
      }, Icon))
      slots.inject('main', () => slots.register({
        name: 'main',
        key: PANEL_ID,
      }, Panel))
    }

    return { inject: ['slots'], apply }
  },
})
