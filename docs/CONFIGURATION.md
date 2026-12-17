# 配置与状态

本页是 `dsh-idle-shutdown` 的完整配置参考。面向操作的步骤见 [使用说明](USAGE.md)；实现细节见 [架构](ARCHITECTURE.md)。

## 配置位置

配置属于 **profile**，不是插件包本身：

- 插件包根目录的 `cordis.patch.yml` 提供默认配置（`id: idle-shutdown`、`name: dsh-idle-shutdown`）。
- 用户设置保存在 profile 的 `cordis.patch.yml` 中，对应 `id: idle-shutdown` 的覆盖项。设置页通过配置编辑器写入这个覆盖项，不会直接改写用户文件。
- `enabled` 是条目级总开关；为 `false` 时插件和界面都不加载。`armed` 是标题栏电源开关，可以在不重启的情况下热切换。

## 配置字段

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 条目总开关；`false` 时插件与界面都不加载 |
| `armed` | `true` | 标题栏电源开关；关闭时停止监控、取消尚可撤销的倒计时并释放防休眠请求 |
| `windows` | `[{ start: '23:00', end: '07:00', repeat: 'daily', persistent: true }]` | 允许触发的时间段；空数组表示全天 |
| `ignoreWindows` | `false` | 一次性立即生效模式：忽略所有时间段，打开时同时打开总开关，提交一次后关闭该模式和总开关；关闭总开关也会结束该模式。可热改，设置页提供开关 |
| `idleMinutes` | `30` | 所有对话空闲多久后开始倒计时。允许小数，最小 `0.05`（3 秒，仅测试），最大 `180`（3 小时） |
| `warningSeconds` | `60` | 可撤销倒计时秒数；`0` 表示立即进入提交；最大 `1800`（30 分钟） |
| `closeLeadSeconds` | `3` | 最后进入不可撤销提交阶段的秒数；范围 3–60。Windows 由系统持有截止时间，macOS/Linux 到点执行 |
| `keepAwakeInWindow` | `true` | 在窗口打开期间阻止系统空闲休眠；仅一次窗口在等待触发期间也保持唤醒；当前仅 Windows 实现 |
| `tickSeconds` | `15` | 安全网评估间隔下限；实际间隔为 `max(60s, 20 × tickSeconds)` |
| `waitingGraceMinutes` | `10` | 最后会话事件为 `assistant/message` 的等待回合在无新日志后还能阻止关机多久 |
| `waitingForUserCountsAsIdle` | `false` | 开启后，未返回的 `ask_user_question` / `exit_plan_mode` 调用、待决定审批和 `assistant/message` 等待回合直接视作空闲；后台任务、终端、排队输入仍算忙碌。可热改，设置页提供开关 |
| `dryRun` | `false` | 只记录决策和将要执行的命令，不真正关机；仍会武装唤醒守卫 |
| `logMaxKB` | `256` | 单代日志最大 KB 数 |
| `logMaxFiles` | `3` | 日志滚动保留的代数上限（0–10） |
| `tempMaxAgeMinutes` | `60` | 原子写临时文件超过该年龄后在启动时清理 |
| `stateFile` | `''` | 状态文件路径；留空使用插件目录内 `.dsh-idle-shutdown/dsh-idle-shutdown-state.json`。设置后状态、日志和守卫文件都放在其所在目录 |

`action` 仅为兼容旧配置保留，取值只能是 `shutdown`；`customCommand`、`closeDshFirst`、`forceCloseAfterCommit` 已移除，旧配置里保留也无害，会被忽略。

### 时间段 `windows`

数组中每个对象的结构：

| 字段 | 必填 | 含义 |
| --- | --- | --- |
| `start` / `end` | 是 | 本地时间 `HH:MM`；`end` 早于 `start` 表示跨零点；`start === end` 表示全天 |
| `repeat` | 否 | `daily`（默认）、`once`（闹钟式仅一次）或 `count`（限次数）。旧值 `today` 读作 `once` |
| `enabled` | 否 | 该定时自己的开关，默认 `true`；只有启用的定时参与触发与等待防休眠 |
| `persistent` | 否 | `true`（默认）触发后保留；`false` 触发后删除。`daily` 强制持久 |
| `remaining` | 否 | 仅 `count`；剩余可用次数，默认 1 |
| `date` | 否 | 仅 `once`；本轮 occurrence 的起始日期。新建时自动取当前/下一次 occurrence |
| `used` | 否 | 仅 `once`；本轮是否已经触发 |
| `skipUntil` | 否 | 跳过本时间段的截止时刻（ISO 时间） |

`expiresAt` 是临时窗口由 `now` 计算出的过期时间，通常由 Host 写入状态，不需要手写。

### 示例

```yaml
- id: idle-shutdown
  name: dsh-idle-shutdown
  config:
    enabled: true
    armed: true
    keepAwakeInWindow: true
    waitingForUserCountsAsIdle: true
    ignoreWindows: false
    idleMinutes: 10
    warningSeconds: 60
    windows:
      - { start: '12:30', end: '13:30', repeat: 'once', persistent: false }
      - { start: '23:00', end: '07:00', repeat: 'daily', persistent: true }
      - { start: '18:00', end: '22:00', repeat: 'count', remaining: 3, persistent: true, enabled: false }
```

- 第一个时间段：仅一次、临时，午间可用。
- 第二个时间段：每天夜间，跨零点。
- 第三个时间段：限三次、当前关闭；可在标题栏开启清单或设置页重新启用。

## 时间段生命周期

- **每天 `daily`**：每天重复；没有“已用”标记。`persistent` 会被强制为 `true`。
- **仅一次 `once`**：锚定到当前/下一次 occurrence 的起始日期。跨零点覆盖到次日上午；触发或该轮结束后失效，不会自动重复；旧值 `today` 兼容读取。
- **限次数 `count`**：每次触发减一；减到 0 后失效（如果 `persistent` 为 `false` 则删除）。
- **临时 `persistent: false`**：到达生命周期终点后自动删除；临时 `once` 在目标轮结束后删除。
- **重新激活**：设置页把失效行的“重复”重新选择，或使用 `/idle-shutdown reactivate [once|count|daily]`。重新激活的持久行会恢复为启用状态。
- **立即生效 `ignoreWindows`**：这是独立于时间段的临时覆盖，不消耗或修改 `windows`；成功提交一次关机后自动写回 `false` 并关闭 `armed`，关闭总开关也会清除。

## 状态文件与持久日志

默认目录：`<插件目录>/.dsh-idle-shutdown/`。如果设置了 `stateFile`，使用其所在目录。

### 状态文件

`dsh-idle-shutdown-state.json`（或 `stateFile`）包含：

- 基础：`version`、`pid`、`runtime`、`armed`、`monitoring`、`updatedAt`、`windows`。
- 时间判定：`inWindow`、`opensInMinutes`、`windowsStale`、`idleSeconds`、`lastActivityAt`。
- 活跃判定：`active`、`activeReasons`、`agents`、`agentCount`、`activeCount`、`pendingInput`。每个 Agent 行还带有 `waitingForUser` 与 `pendingUserWait`，用于区分“执行中”和“等待用户回答/审批”；配置快照中带 `waitingForUserCountsAsIdle` 与 `ignoreWindows`。
- 倒计时：`pending`（`phase`、`window`、`remainingSeconds`、`graceSeconds`、`cancelSeconds`、`canCancel`）。
- 防休眠：`keepAwake`（`active`、`how`、`pid`、`targetEnd`、`reason` 等）。
- 历史与诊断：`triggerCount`、`lastTrigger`、`lastCancel`、`lastSkip`、`lastConsume`、`lastExpire`、`lastReactivate`、`lastAbort`、`lastAction`、`lastBlocked`、`lastSave`、`lastError`、`stats`、`files`。

`windowsStale: true` 表示开关可能开着，但没有任何已启用时间段会开启；此时不会触发。这通常意味着需要重新选择重复方式或启用至少一个定时。

### 持久日志

`dsh-idle-shutdown.log` 追加记录关键时间线：监控启停、配置保存、窗口开闭、空闲阈值达到但被窗口挡住、触发/取消/跳过、长驻防休眠启停、关机命令、挂起/改钟判定等。日志时间使用 ISO UTC。

### 保留策略

- 状态文件就地原子覆盖；只有内容变化或达到写入节流间隔才落盘。
- 日志按 `logMaxFiles` 代 × `logMaxKB` 滚动，超限先删最老的一代。
- 崩溃残留的 `*.tmp` 超过 `tempMaxAgeMinutes` 在启动时清理。
- 只匹配本插件自己的文件名；不会动同目录其他文件。
- 重载、禁用、重启 DSH 保留这些诊断文件；卸载插件时删除整个插件目录及其运行数据。如果插件目录不可写而退到系统临时目录，卸载时也会清理回退文件。

## 安全相关配置建议

- 演练时设置 `dryRun: true`，并配合较小 `idleMinutes` 和覆盖当前时间的临时时间段；确认日志后再关闭 `dryRun`。
- 如果不希望机器在等待触发时被保持唤醒，设置 `keepAwakeInWindow: false`；这不会解决窗口开始前系统已经睡眠的问题，相关电源设置见 [故障排查](TROUBLESHOOTING.md#系统睡眠或-modern-standby)。
- 不要把 `idleMinutes` 设得比系统睡眠超时更短来当作“防止系统先睡”的替代方案；那只能在所有对话都空闲时略早触发，无法防止 Agent 仍在工作时系统休眠。
- 收到底层 `lastError` 时先看日志定位是电源命令被拒绝、设置非法还是权限问题。
