# 架构

插件由 Host 半边和浏览器半边组成，没有构建步骤和运行时依赖：

- `index.js`：Host 插件。负责调度、活跃判定、时间段、倒计时、提交链、唤醒守卫、状态/日志、命令和本地 HTTP 路由。
- `client.js`：浏览器半边。通过 `window.__ModuleLoader__` 注册标题栏按钮、撤销/选择清单、设置页和长轮询。
- `cordis.patch.yml`：bundle 的默认插入行与配置。
- `locale/*.json`、`icon.svg`：插件管理页展示用元数据。
- `docs/`：面向使用者和维护者的文档。

## 数据流

```text
Session 事件 ─┐
Agent 状态  ─┼─▶ index.js（Host）─▶ 判定：空闲？在窗口？─▶ 倒计时 ─▶ 提交
jobs/终端   ─┘        │
                      ├─▶ 状态文件 + 持久日志（插件目录 .dsh-idle-shutdown/）
                      ├─▶ /idle-shutdown/state（长轮询）
                      └─▶ 唤醒守卫 + 关机命令
                                 │
              client.js ─────────┘
              ├─ 标题栏电源/撤销按钮、选择清单、进度条
              └─ 设置页（内联在 client.js 中）
```

## 调度：事件驱动，不轮询

- 空闲计时是一次性定时器，设在“最后活动时间 + `idleMinutes`”那一刻；每个对话事件都把截止时间往后移。
- 窗口开/关各有一个边界定时器；倒计时由提交定时器驱动。
- 安全网评估间隔为 `max(60s, 20 × tickSeconds)` 秒，只用于纠正漏掉的事件（例如在监听器之外启动的后台作业）。
- 开关关闭时完全停止：不挂会话监听、不扫描、不设定时器。
- 时间全部使用本机本地时间；`once` 的跨零点 occurrence 以起始日期为锚点。

### 立即生效（忽略时间段）

`ignoreWindows` 是单次覆盖开关，不改写 `windows`。为 true 时，`currentGate()` 用空时间段（全天）计算，`inWindow` 为真、`windowsStale` 为假，倒计时触发时 `pending.window` 为 `null`，因此不消耗原时间段；`msUntilGateChange()` 返回 `null`，长驻防休眠按全天 lease 处理。成功提交时 `consumeImmediateMode()` 通过配置编辑器写回 `ignoreWindows: false` 和 `armed: false`，使下次启动不会在原时间段上自动再次触发；取消倒计时不写回。保存 `/idle-shutdown/state` 的 `armed:false` 以及命令 `off` 也会把 `ignoreWindows` 一起关闭。

## 活跃判定

回合/步骤状态、Agent 运行状态、jobs 和终端是“状态即忙”；其余依赖事件时间在 grace 窗口内判断。深扫（`jobs.list()`、终端）只在倒计时进行中或空闲已到阈值时执行，并有三条短路：

- 事件即证据：没有近期事件、开放步或运行中作业时，权威扫描得不到新信息就跳过；
- 父先子后，命中即停；
- 日志偏移未变时不再探测。

“活跃”只看 DSH 内部的对话事件和 Agent 状态；鼠标键盘活动不算。会话标题、检查点等簿记事件不刷新空闲计时，避免用户离开后被后台记录无限推迟。

### 等待用户回答/批准

`waitingForUserCountsAsIdle` 默认为 `false`。开启时，事件监听会记录未返回的 `ask_user_question` / `exit_plan_mode` 工具调用、以及 `approval/asked` 到 `approval/decided` 之间的待定审批；`classifyAgent` 在未结束回合内优先把这类状态视作空闲，因此 `running-step` 不再阻止关机。后台任务、终端活动和排队输入仍分别产生自己的忙碌原因。

实时事件会增量维护这些集合；如果打开开关或重载时问题已经存在，`reconcileTree` 会从当前未结束回合的 Session 事件重建等待状态（只读取当前 open turn，避免旧审批泄漏到新回合）。开启该选项时，树扫描也不会在第一个“看起来忙碌”的父 Agent 上提前停止，确保等待中的提问/审批能被识别。会话事件处理同时更新 `lastEventType`，所以最后一条事件为 `assistant/message` 的等待回合会按 `waitingGraceMinutes` 处理。

## 挂起与时钟识别

Windows 会合并后台计时器，定时器迟到几秒是正常的。插件同时记录墙钟与 `hrtime` 单调时钟：

- 只有墙钟前进明显多于单调时钟（漂移 > 60 秒）或迟到 > 120 秒，才判定为挂起/唤醒并重置空闲时钟。
- 提交前再次检查迟到和漂移；倒计时跨过休眠或时钟跳变就取消并重置空闲时钟，避免用户刚唤醒电脑就被退休的倒计时关机。
- 某些虚拟机中 vCPU 暂停会让单调钟停走、RTC 继续走，也会被判定为挂起；这会推迟或取消动作，不会误关机。

## 提交链

1. 倒计时结束前 `closeLeadSeconds`（默认 3 秒）进入不可撤销的提交阶段：
   - 消耗时间段（`count` 减一、`once` 标记已用、临时窗口删除）；
   - 启动短时唤醒守卫，确认 `SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED)` 已生效；
   - Windows：`shutdown /s /t ceil(剩余秒数)`，上限为 `closeLeadSeconds`，截止时间由系统持有；
   - macOS / Linux：没有“系统持有截止时间”的关机命令，到点时才执行 `osascript … to shut down` / `systemctl poweroff`。
2. DSH 不由插件代码退出：系统关机时发送 `WM_QUERYENDSESSION`/`WM_ENDSESSION`，Electron 正常退出；`/t > 0` 隐含强制结束，应用无法阻止关机。
3. 如果命令已发出但机器没有关（例如外部执行了 `shutdown /a`），插件在约 12 秒后清掉停留在 `committing` 的倒计时并记录 `lastAbort`。

为什么只把最后 3 秒交给系统：`shutdown /t` 的倒计时按系统运行时间计算（包含睡眠）；如果把数小时倒计时交给它，机器睡醒时会立刻执行。3 秒足够让系统接住，又不会形成第二个不可控的长倒计时。

## 防休眠守卫

### 短时交接守卫

- Windows：PowerShell + `SetThreadExecutionState`，通过 WMI `Win32_Process.Create` 启动隐藏进程，运行在 Electron Job 对象之外；父进程是 WMI 服务进程。插件启动时清理上次残留的脚本、包装、marker。
- 只请求 `ES_SYSTEM_REQUIRED`，不请求 `ES_DISPLAY_REQUIRED`，不会点亮屏幕。
- 一次性：请求随进程结束而失效；脚本按 `-Seconds` 持有并在 finally 释放。
- 短时守卫每 0.5 秒查看系统日志中的 1075（用户中止关机），只认布防之后的事件；外部 `shutdown /a` 会使其约 1 秒内释放。
- macOS 用 `caffeinate -i -t N`，Linux 用 `systemd-inhibit --what=sleep --mode=block sleep N`。

### 长驻窗口守卫（`keepAwakeInWindow`）

- 等待触发期间使用单独的隐藏 PowerShell 进程持有 `ES_SYSTEM_REQUIRED`，解决“系统空闲休眠先于插件空闲阈值”的问题。
- 触发条件：Windows、`keepAwakeInWindow` 开启、`armed` 开启、监控运行，并且存在打开的已启用窗口，或一个即将发生的 `once` 窗口。全天模式没有自然终点，按 6 小时租约持有并在过期前续租。
- 生命周期：窗口关闭、总开关关闭、插件卸载时写 stop 文件；Host 进程退出时守卫通过 HostPid 检查退出；脚本在 finally 调用 `SetThreadExecutionState` 释放请求。stop 文件由 Host 在停止/重新启动守卫时处理。
- 长驻模式不轮询事件日志，避免整晚的额外查询；守卫文件与短时守卫分开命名。
- 合盖、手动睡眠或系统策略仍可能强制待机；该守卫只阻止空闲睡眠。

> 多实例共享同一插件目录时的 stop 文件名隔离仍是后续改进项；当前单实例/单 profile 使用不受影响。

## 平台动作

`powerActionPlan()`、`keepAwakePlan()` 等纯函数按平台分派：

| | 关机 | 防休眠 |
| --- | --- | --- |
| Windows | `shutdown.exe /s /t N`（系统持有截止时间） | PowerShell + `SetThreadExecutionState`（WMI 隐藏进程） |
| macOS | `osascript … to shut down`（到点执行） | `caffeinate -i -t N` |
| Linux | `systemctl poweroff` | `systemd-inhibit --what=sleep` |

Windows 是完整支持并实测的平台；macOS / Linux 已适配但未在真机验证。更完整的平台行为见 [平台支持](PLATFORMS.md)。

## 性能设计

- 事件驱动，没有固定轮询；空闲时零周期唤醒。
- 事件只更新“最后活动时间”和 500ms 防抖落盘，不做扫描。
- 两段式扫描：每 tick 只做便宜判定；jobs 与终端只在必要时机查。
- 状态文件脏写节流：内容变化或距上次写入满 60 秒才落盘。
- 快照只保留活跃 Agent 行，并用 `stats` 暴露 ticks/writes/serviceCalls。
- 设置页内联在 `client.js` 中，随客户端包加载，不依赖 `dsh-app://` 下不可用的动态 `import()` 分块。
- 长轮询按读/写分离版本号，页面隐藏时等待放长到 60 秒，倒计时期间缩短到 1.5 秒。
- 不可撤销阶段的进度和剩余秒数由客户端 500ms 本地时钟驱动，不必等待 Host 推送。

## 项目结构

```text
dsh-idle-shutdown/
├── index.js               # Host：调度、活跃判定、提交链、路由、命令、纯函数
├── client.js              # 浏览器：标题栏按钮/清单、设置页、长轮询、locale、slot 注册
├── cordis.patch.yml       # 默认插入行与配置
├── package.json           # bundle 清单、exports、files、engines
├── locale/en.json         # 插件管理页标题与描述（英文）
├── locale/zh.json         # 插件管理页标题与描述（中文）
├── icon.svg               # 插件图标
├── self-test.mjs          # 假 Host 自测（不执行真实关机）
├── verify-clock.ps1       # 需管理员权限的时钟探针
├── docs/                  # 使用、配置、架构、平台、排错文档
├── CHANGELOG.md           # 版本变更
├── CONTRIBUTING.md        # 开发与提交约定
├── SECURITY.md            # 安全策略
└── LICENSE
```

运行期目录 `.dsh-idle-shutdown/` 由插件在安装目录内创建，内含 `.gitignore`；它不在源码仓库中，卸载插件时随目录一起删除。

## 相关文档

- [使用说明](USAGE.md)
- [配置与状态](CONFIGURATION.md)
- [平台支持](PLATFORMS.md)
- [故障排查](TROUBLESHOOTING.md)
