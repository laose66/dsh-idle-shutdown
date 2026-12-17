# 贡献指南

感谢参与 `dsh-idle-shutdown`。本页说明开发环境、自测、提交和 PR 约定；使用和配置问题先看 [README](README.md)、[使用说明](docs/USAGE.md) 与 [故障排查](docs/TROUBLESHOOTING.md)。

## 报告问题

提交 issue 时请尽量包含：

- 插件版本（`package.json` / 插件页）和 DSH 版本（示例：`0.3.0-rc.2`）；
- 操作系统及版本，笔记本请说明是否使用电池、是否有合盖/Modern Standby；
- 期望行为与实际行为；
- 是否已启用、`armed`、当前时间段配置、`dryRun` 状态；
- 状态文件关键内容（`armed`、`monitoring`、`inWindow`、`windowsStale`、`activeReasons`、`pending`、`lastBlocked`、`lastError`）和持久日志尾部；
- 可复现的步骤或最小配置。

**不要在公开 issue 中粘贴凭证、个人路径以外的敏感信息或完整用户数据。** 安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

## 开发环境

- 目标 DSH 版本：`^0.3.0-rc.2`（当前在 0.3.0-rc.2 上测试）。
- 插件是纯 ESM JavaScript，**没有构建步骤和运行时依赖**；Host 只用 Node 标准库，客户端由 DSH 的模块加载器加载。
- 完整功能测试在 Windows 上进行；macOS/Linux 的代码路径已适配，但维护者未在真机验证，修改相关代码时请注明验证范围。

### 本地开发

推荐用本地目录安装，这样修改源码后可以由插件管理器热重载：

1. 在 DSH 的 **插件 → 添加插件** 选择本目录（或由 agent 使用 `plugin_manager` 安装绝对目录路径）；
2. 修改 `index.js` / `client.js` 等文件后，在插件管理器中对 `dsh-idle-shutdown` 重新启用条目，或刷新页面；
3. 若修改的是客户端，刷新 DSH 页面以加载新的 `client.js`。

> 不要直接改已安装到 `node_modules/dsh-idle-shutdown` 的副本。插件管理器在安装或卸载其他插件时会触发 pnpm 同步，可能按锁文件把它恢复成原始版本，覆盖手工修改。本项目的开发自测不会碰真实电源，但本地安装前仍请先关闭标题栏开关。

### 自测

```bash
node self-test.mjs
```

自测使用假 Host 和 `dryRun: true`，覆盖时间段/`once`/`enabled`、跳过/消耗/重新激活、平台计划、守卫脚本、挂起判定、状态文件、路由/命令和关闭总开关取消倒计时等。Windows 上提交场景会短暂启动唤醒守卫；不会执行真实关机。测试结束可能因为守卫进程临时占用目录而留下 `idle-shutdown-*` 临时目录，这是清理限制，不是断言失败。

也建议做语法检查：

```bash
node --check index.js
node --check client.js
```

### `verify-clock.ps1`

该脚本**需要管理员权限**，会修改系统时钟、下达 `shutdown /s /t 120` 并尝试恢复。它不是日常自测的一部分，也不适合 CI。运行前务必阅读脚本内容并关闭标题栏开关；不要在正在工作的机器上随意运行。

## 代码约定

- 保持无运行时依赖；新增依赖需要有明确理由并更新 README 的兼容性/安全说明。
- Host 代码使用 Node ESM；客户端代码放在 `window.__ModuleLoader__.load` 工厂中，并保持模块 id 为包名 `dsh-idle-shutdown`。
- 保持现有代码风格：2 空格缩进、无分号风格与现有文件一致、尽量使用纯函数拆分可测试逻辑。
- 不要用修改 `node_modules` 的方式实现功能；所有源码改动提交到仓库，并通过安装源更新。
- 保持文档与代码同步：用户可见行为变化更新 `README.md` 对应摘要、`docs/` 详细文档和 `CHANGELOG.md`。
- 不要在测试中触发真实关机；涉及电源动作的测试使用 `dryRun` 或直接测试纯函数/计划。

## 提交与 PR

- Commit 使用 [Conventional Commits](https://www.conventionalcommits.org/) 风格，例如：
  - `feat: ...`
  - `fix: ...`
  - `docs: ...`
  - `test: ...`
  - `refactor: ...`
- 一个提交聚焦一个逻辑变更；PR 描述写清动机、行为变化、测试方式、平台验证范围和已知限制。
- 面向用户的变更请同步更新 `CHANGELOG.md`。
- PR 前运行 `node self-test.mjs`，并在 DSH 中实际验证相关 UI/交互；无法验证的平台请明确写出。
- 对主仓库的变更通过 fork + PR 提交；涉及发布版本的改动需要维护者确认版本号和合并顺序。

## 文档约定

- `README.md` 保持为入口：安装、快速开始、常用配置、安全边界、文档索引。
- 深入内容放 `docs/`：`USAGE.md`（交互）、`CONFIGURATION.md`（配置/状态）、`ARCHITECTURE.md`（实现）、`PLATFORMS.md`（平台）、`TROUBLESHOOTING.md`（排错）。
- 更新日志按版本列在 `CHANGELOG.md`，不要在 README 里堆叠历史。
- 相对链接请指向实际存在的文件；发布前检查 `docs/` 与 README 的链接。
