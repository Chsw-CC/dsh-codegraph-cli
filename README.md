# dsh-codegraph-cli

[![npm version](https://img.shields.io/npm/v/dsh-codegraph-cli.svg)](https://www.npmjs.com/package/dsh-codegraph-cli)
[![license](https://img.shields.io/npm/l/dsh-codegraph-cli.svg)](./LICENSE)

一个 DeepSeek Harness (DSH) 插件：**不内置 CodeGraph、不依赖 `@colbymchenry/codegraph` 包**，只调用本机 PATH 上的 `codegraph` CLI；完整保留原 `dsh-codegraph` 的调用逻辑，并新增 CLI 版本检测与一键更新。

兼容 DSH 0.1.x – 0.4.x（含 `0.4.0-rc.1`）；所有工具声明 `host: 'independent'`，在执行主机模式下仍作用于本机 CLI。

## Web 管理面板

插件附带浏览器半区（`client.js`）：左侧栏新增「CodeGraph CLI」入口，主区面板可查看安装状态、当前/最新版本与可执行文件路径，并直接**安装、检查更新、一键升级、强制重装、卸载**本机 CodeGraph CLI（升级方式可选 `auto` / `cli` / `npm`）。

面板通过宿主 HTTP API 操作，与模型工具共用同一套 CLI 逻辑：

| 端点 | 用途 |
| --- | --- |
| `GET /api/dsh-codegraph-cli/status` | 当前状态与更新检测（`?force=1` 强制刷新） |
| `POST /api/dsh-codegraph-cli/install` | 安装 CLI（`npm i -g @colbymchenry/codegraph@latest`） |
| `POST /api/dsh-codegraph-cli/update` | 一键升级 / 强制重装（`{ force, method }`） |
| `POST /api/dsh-codegraph-cli/uninstall` | 卸载 CLI（需 `{ confirm: true }`） |

安装后重启 DSH 或刷新 Web 页面即可看到面板入口。

## 设计边界

| 项 | 说明 |
|---|---|
| 不内置 | 插件 `package.json` 无 `@colbymchenry/codegraph` 依赖、无随包二进制；运行时通过 `subprocess.resolveExecutable('codegraph')` 解析本机可执行文件 |
| 保留原逻辑 | 13 个 `codegraph_*` 工具（`surface: 'core'` 默认 4 个 + `full` 全部）、`systemPrompt.section(order: 98)` 命令式指引、`agent/inbox/inserted` 前置注入（frontload）、符号链接工作区多仓库聚合、终端卡片展示、懒解析执行器 |
| 新增 | `codegraph_cli_status`（更新检测）与 `codegraph_cli_update`（一键更新）；后台非阻塞检测；`codegraph_status` 输出追加过期提示 |

## 前置条件

本机已安装 CodeGraph CLI（任选其一，并确保 `codegraph` 在 PATH 中）：

```powershell
npm i -g @colbymchenry/codegraph
codegraph version
```

## 安装

```bash
dsh plugin --profile desktop add dsh-codegraph-cli
# 或指定其他 profile，例如 web
dsh plugin --profile web add dsh-codegraph-cli
```

也可从源码安装：

```bash
dsh plugin --profile desktop add github:Chsw-CC/dsh-codegraph-cli
```

或把本目录复制到 profile 的 `node_modules/dsh-codegraph-cli`，并在 `cordis.patch.yml` 增加：

```yaml
- insert:
    - id: dsh-codegraph-cli
      name: dsh-codegraph-cli
```

重启 DSH 后生效。

## 新增工具

- **`codegraph_cli_status`**：检测本机 CLI 版本和最新版。优先执行 `codegraph upgrade --check`（解析 `current vX latest vY`），失败时回退 `npm view @colbymchenry/codegraph version` + `codegraph version`。返回 `{ bundled:false, installed, executable, currentVersion, latestVersion, updateAvailable, source, checkedAt }`。结果按 `updateCheckTtlMs` 缓存，`force: true` 强制刷新。
- **`codegraph_cli_update`**：一键更新。默认 `codegraph upgrade`（仅新版才装），`force: true` 传 `--force` 重装；CLI 不可用时自动回退 `npm i -g @colbymchenry/codegraph@latest`；`method` 可显式指定 `auto` / `cli` / `npm`。返回更新前后版本与命令输出。

## 配置（组合层 `config`）

```yaml
- insert:
    - id: dsh-codegraph-cli
      name: dsh-codegraph-cli
      config:
        guideSearch: true          # 注入 order=98 的优先使用指引
        surface: core              # core 或 full
        frontload: true            # 结构化 prompt 前置注入
        checkUpdates: true         # 后台更新检测
        updateCheckTtlMs: 21600000 # 缓存 6 小时
        updateMethod: auto         # auto | cli | npm
        notifyOutdated: true       # 发现新版本时追加提示 section
```

## 更新检测原理

1. `apply()` 后异步跑一次 `checkCliUpdate()`，不阻塞启动，所有异常静默吞掉。
2. `codegraph upgrade --check` 是官方只读命令，输出 `current vX latest vY`；用版本号数值比较判定 `updateAvailable`。
3. 发现新版时：更新缓存、`codegraph_status` 输出追加一行提示、并尝试注册 `order: 97` 的提示 section；模型也可随时主动调 `codegraph_cli_status` / `codegraph_cli_update`。
4. `codegraph_cli_update` 完成后清空缓存并重新检测，返回 `beforeVersion` / `afterVersion` / `updateAvailable`。

## 本地验证

```bash
node --check lib/index.js
node test/smoke.mjs     # 使用 test 用桩模块 + 真实本机 CLI 验证检测与一键更新逻辑
```

`test/smoke.mjs` 会拦截真正的 `upgrade` 执行，不会改动你本机的 CodeGraph 安装。

## 许可

MIT
