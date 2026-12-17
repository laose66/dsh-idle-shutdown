# 空闲关机 · dsh-idle-shutdown

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![DSH plugin](https://img.shields.io/badge/DSH-plugin-dsh--plugin-5b8def)](https://github.com/topics/dsh-plugin)

DeepSeek Harness 插件：**当所有对话都空闲、且当前处于你设定的时间段内时，关闭电脑**。它只执行“空闲 → 关机”这一件事——不做重启、休眠、睡眠或自定义命令；DSH 由系统关机流程正常关闭。

> 适合挂机任务：等所有 Agent 和对话真正空闲后再安全关机，而不是在任务执行中途误触发。

## 特性

- **灵活的时间段**：每天 / **仅一次（闹钟式）** / 限次数 × 持久 / 临时；跨零点直接写；没有时间段＝全天。
- **立即生效模式**：设置页打开“立即生效（忽略时间段）”后会同时打开总开关，并在任何时间只按对话空闲触发；提交一次后关闭该模式并关闭总开关，不消耗原有时间段。
- **标题栏开关与多选定时**：从关闭切到开启时弹出“选择要开启的定时”清单，可多选；每个定时还有独立的 `enabled` 开关，设置页也可逐个启用。
- **真正判断“对话是否空闲”**：会话事件、未结束的回合/步骤、运行中的后台任务、终端活动、排队输入都算忙碌；鼠标键盘活动不算。
- **等待用户时也可视作空闲（可选）**：`waitingForUserCountsAsIdle` 开启后，会话在提问、等待计划确认或等待权限批准时，仍从最后一次活动起计算空闲，不会因开放步骤一直阻止关机；后台任务、终端活动和排队输入仍按原规则判断。
- **可撤销倒计时**：空闲达到阈值后开始倒计时；任何对话活动都会取消。最后 `closeLeadSeconds` 秒进入不可撤销的提交阶段；Windows 由系统关机命令持有截止时间，macOS/Linux 到点执行。
- **等待触发时防休眠**：`keepAwakeInWindow` 在窗口打开期间阻止系统空闲休眠；仅一次窗口从设置起一直保持到本轮结束；全天模式使用可续租的租约。当前仅 Windows 实现。
- **睡觉后不会醒来就关机**：提交前检测挂起/改钟；确认系统已被唤醒或时钟跳变时，取消而不是立刻关机。
- **可诊断**：状态文件 + 滚动持久日志；`dryRun` 可安全演练；`/idle-shutdown status` 查看当前判定。
- **Windows 完整实测**；macOS / Linux 已适配但未在真机验证。

## 兼容性

| 项目 | 支持情况 |
| --- | --- |
| DSH | `^0.3.0-rc.2`（在 0.3.0-rc.2 上测试） |
| Windows | **完整支持并实测**：关机、WMI/PowerShell 守卫、最后几秒交接 |
| macOS | 已适配，**未真机验证** |
| Linux | 已适配，**未真机验证** |
| 长驻防休眠 `keepAwakeInWindow` | 仅 Windows 实现 |

插件本身不访问外部网络；它只与本地 DSH 路由、系统电源接口和本地状态文件交互。运行期状态、日志与唤醒守卫脚本位于插件目录的 `.dsh-idle-shutdown/`，卸载插件时一并删除（详见 [配置与状态](docs/CONFIGURATION.md)）。

## 安装

### 从“发现”索引安装（推荐）

DSH 本身不内置中心商店或索引源；“插件 → 发现”展示的是**你添加的索引源**。可以添加社区索引：

```text
https://whoishuhu.github.io/dsh-plugin-index/index.json
```

1. 打开 **插件 → 实验性插件 → 自定义插件索引**。
2. 打开 **插件 → 发现 → 添加索引源**，粘贴上面的 URL。
3. 搜索“空闲关机”或 `dsh-idle-shutdown`，确认来源后安装。

本仓库带有 `dsh-plugin` GitHub topic，会被该 `dsh-plugin` 索引自动收录；收录由外部索引维护，收录状态与版本以索引为准。`dsh-market` 使用的精选目录则由社区 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 维护，遵循其收录流程。

> DSH 官方文档说明：DSH 不内置任何索引源，索引是第三方内容；安装前请核对确认框里的来源。参见 [DSH 插件索引说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/plugin-market.zh.md)。

### 从 GitHub / 固定版本安装

在 DSH 的 **插件 → 添加插件** 中粘贴：

```text
github:laose66/dsh-idle-shutdown
```

安装需要能访问 `github.com`。如果遇到 `connection to github.com timed out`，改用打包地址：

```text
https://codeload.github.com/laose66/dsh-idle-shutdown/tar.gz/refs/heads/main
```

固定版本时把 `refs/heads/main` 换成已有版本标签（例如 `refs/tags/v2.3.7`）即可。更多排错见 [故障排查](docs/TROUBLESHOOTING.md)。

### 从本地目录安装

DSH → **插件 → 添加插件** → 选择本目录；或由 agent 使用 `plugin_manager` 安装绝对目录路径。开发插件时推荐本地目录安装，修改源码后通过 HMR/重新加载生效。

### 更新与卸载

- 插件管理器中的“更新”会重新解析当前安装源；请保持安装源与你的版本来源一致。
- **不要直接手改已安装到 `node_modules` 的插件副本**：pnpm 同步其他插件时可能用锁文件里的版本覆盖这些文件。需要修改时请使用本地目录安装，或先提交到仓库再更新安装源。
- 卸载插件会删除插件目录及其 `.dsh-idle-shutdown/` 运行数据；重载、禁用或重启 DSH 不会删除这些文件。

## 快速开始

1. 安装并启用 **dsh-idle-shutdown**。
2. 打开 **设置 → 空闲关机**，配置时间段、空闲等待时间、倒计时和“等待触发时阻止系统自动休眠”。
3. 关闭设置弹窗后，点击标题栏右上角的**电源按钮**。从关闭切到开启时会弹出定时清单：勾选 `23:00–07:00` 等定时并确认。
4. 用 `/idle-shutdown status`、状态文件或持久日志确认当前状态。

> 设置弹窗打开时，其模态层会挡住标题栏按钮的点击；这是 DSH 设置页的边界，请先关闭设置弹窗再点标题栏按钮。

## 使用摘要

### 标题栏按钮

- **关闭 → 开启**：弹出多选定时清单，只有勾选的定时才会生效；勾选已失效的定时会按闹钟方式重新激活。
- **开启 → 关闭**：立即关闭监控，取消尚可撤销的倒计时并释放等待期间的防休眠请求；进入不可撤销提交阶段后的最后几秒无法撤销。
- **倒计时中**：按钮变为“撤销”，可取消本次或取消并跳过当前时间段。任何对话活动也会取消。
- **最后 `closeLeadSeconds` 秒**：按钮显示进度条，进入不可撤销提交阶段；Windows 由系统命令持有，macOS/Linux 到点执行。

### 时间段

每个时间段可以设置：

- `start` / `end`：本地时间 `HH:MM`；`end` 早于 `start` 表示跨零点。
- `repeat`：`daily` / `once` / `count`，分别是每天、闹钟式仅一次、限次数。
- `enabled`：该定时自己的开关；全局 `armed` 是总开关。
- `persistent`：触发后保留（失效后需重新激活）还是临时删除。

完整的字段、生命周期与示例见 [配置与状态](docs/CONFIGURATION.md#时间段-windows)。

### 什么算“活跃对话”

以下任一条件都会重置空闲计时：

- 任意 Agent 回合未结束且在等待/活动窗口内仍有会话事件；
- 任意 Agent 步骤未结束且驱动仍在运行；
- 任意 Agent 名下仍有运行中的后台任务；
- 任意 Agent 的终端仍有活动；
- 任意 Agent 有排队输入。

鼠标键盘活动、只打开页面不对话**不算**活跃。默认情况下，未返回的 `ask_user_question` / `exit_plan_mode` 调用或待处理审批仍按执行中的步骤处理；开启 `waitingForUserCountsAsIdle` 后，这类等待用户回答/确认/批准的状态直接视作空闲。`waitingGraceMinutes` 用于最后一条会话事件为 `assistant/message` 的等待回合。详见 [使用说明](docs/USAGE.md#什么算活跃对话)。

### 常用命令

| 命令 | 作用 |
| --- | --- |
| `/idle-shutdown status` | 查看开关、时间段、是否在窗口内、空闲时长、倒计时和状态文件 |
| `/idle-shutdown on` / `off` | 开启 / 关闭监控（关闭会取消尚可撤销的倒计时） |
| `/idle-shutdown cancel` | 撤销当前倒计时 |
| `/idle-shutdown skip` | 撤销并跳过当前时间段 |
| `/idle-shutdown now` | 立即开始一次倒计时（仍受开关、时间段和 `dryRun` 约束） |
| `/idle-shutdown reactivate [once\|count\|daily]` | 重新激活第一条失效的持久时间段（旧参数 `today` 兼容为 `once`） |

## 常用配置

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 条目总开关；`false` 时插件与界面都不加载 |
| `armed` | `true` | 标题栏电源开关（可热改） |
| `windows` | `23:00–07:00` 每天 | 允许触发的时间段；空数组表示全天 |
| `ignoreWindows` | `false` | 一次性忽略所有时间段、立即按空闲触发；触发提交后关闭该模式和总开关 |
| `idleMinutes` | `30` | 所有对话空闲多久后开始倒计时；可配置小数，最大 180 分钟 |
| `warningSeconds` | `60` | 可撤销倒计时长度 |
| `closeLeadSeconds` | `3` | 最后进入不可撤销提交阶段的秒数（3–60）；Windows 由系统持有截止时间 |
| `keepAwakeInWindow` | `true` | 窗口打开/仅一次等待触发时阻止空闲休眠；当前仅 Windows |
| `waitingForUserCountsAsIdle` | `false` | 等待用户回答/计划确认/权限批准时也视作空闲（设置页可切换） |
| `dryRun` | `false` | 只记录决策与命令，不执行关机，适合演练 |
| `stateFile` | `''` | 状态文件路径；留空使用插件目录内 `.dsh-idle-shutdown/` |

完整配置项（含 `tickSeconds`、`waitingGraceMinutes`、日志上限、旧字段兼容说明）见 [配置与状态](docs/CONFIGURATION.md)。

## 已知限制与安全说明

- 插件只看 DSH 内部的对话活动；系统锁屏、鼠标键盘操作不会阻止或唤醒它。
- `keepAwakeInWindow` 只阻止**空闲睡眠**，不锁屏、不点亮屏幕；合盖、手动睡眠或系统策略仍可能让机器进入待机。系统一旦进入待机，插件无法触发，请同时检查系统电源/合盖设置。
- 最后 `closeLeadSeconds` 秒不可撤销（Windows 由系统持有截止时间）；Windows 上的 `shutdown /a` 等外部操作不算插件撤销，插件会在稍后清理倒计时并记录 `lastAbort`。
- 插件不负责重启、休眠、睡眠或自定义命令，也不负责关闭 DSH；这些动作的边界与平台差异见 [平台支持](docs/PLATFORMS.md)。
- 标题栏按钮会被 DSH 设置弹窗的模态层遮挡；点它前先关闭设置弹窗。
- macOS / Linux 路径未在真机验证，请先在可恢复环境测试；Windows 是完整支持平台。

## 文档

| 文档 | 内容 |
| --- | --- |
| [使用说明](docs/USAGE.md) | 标题栏、设置页、时间段生命周期、活跃判定、命令 |
| [配置与状态](docs/CONFIGURATION.md) | 完整配置字段、示例、状态文件、持久日志与保留策略 |
| [架构](docs/ARCHITECTURE.md) | 调度、活跃判定、倒计时提交链、防休眠守卫、数据流 |
| [平台支持](docs/PLATFORMS.md) | Windows / macOS / Linux 的电源动作、防休眠与已知限制 |
| [故障排查](docs/TROUBLESHOOTING.md) | 安装错误、未触发排查、休眠/Modern Standby、`dryRun` 演练 |
| [更新日志](CHANGELOG.md) | 版本变更 |
| [贡献指南](CONTRIBUTING.md) | 开发、自测、提交与 PR 约定 |
| [安全策略](SECURITY.md) | 漏洞报告与安全边界 |

## 开发与测试

```bash
node self-test.mjs
```

自测使用假 Host 和 `dryRun: true`，不会真正关机；Windows 上会短暂启动唤醒守卫。开发约定、提交风格和 `verify-clock.ps1` 的注意事项见 [贡献指南](CONTRIBUTING.md)。

## 许可

MIT，见 [LICENSE](LICENSE)。
