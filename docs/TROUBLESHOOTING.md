# 故障排查

本页覆盖安装/更新、没有触发、系统先睡和诊断方法。使用说明见 [使用说明](USAGE.md)，配置字段见 [配置与状态](CONFIGURATION.md)。

## 快速判断“为什么没有关机”

按顺序检查：

1. **总开关与监控**：`/idle-shutdown status` 或状态文件里的 `armed`、`monitoring` 是否为 `true`？标题栏按钮是否点亮？
2. **时间窗口**：状态文件 `inWindow` 是否为 `true`？`windowsStale` 是否为 `true`？失效的 `once` / `count` 定时需要重新选择重复方式或重新启用。如果不想使用时间段，可在设置页打开“立即生效（忽略时间段）”（`ignoreWindows`）；它会让当前这一轮忽略所有时间段，成功提交后自动关闭。
3. **活跃对话**：`active`、`activeReasons` 是否非空？仍在运行的回合、步骤、后台任务、终端或排队输入都会阻止关机。若 `activeReasons` 含 `running-step:`，检查该会话是否正在等待 `ask_user_question`、`exit_plan_mode` 计划确认或权限审批；可开启 `waitingForUserCountsAsIdle` 将这类等待视作空闲。
4. **空闲阈值与倒计时**：`idleSeconds` 是否达到 `idleMinutes × 60`？`pending` 是否进入 `countdown`？`lastBlocked` 是否记录了“被窗口挡住”？
5. **系统是否已睡眠**：见下面的 [系统睡眠或 Modern Standby](#系统睡眠或-modern-standby)。机器睡着时插件无法触发。
6. **是否被外部取消/拒绝**：看 `lastError`、`lastAbort`、日志尾部；关机命令被系统拒绝时会记录并保持 DSH 运行。

### 诊断文件

默认在插件目录内：

```text
<插件目录>/.dsh-idle-shutdown/dsh-idle-shutdown-state.json
<插件目录>/.dsh-idle-shutdown/dsh-idle-shutdown.log
```

- 状态文件包含 `armed`、`monitoring`、`inWindow`、`opensInMinutes`、`windowsStale`、`idleSeconds`、`activeReasons`、`pending`、`keepAwake`、`lastBlocked`、`lastError`、`triggerCount`、`lastAction` 等字段。
- 持久日志按时间追加监控启停、窗口开闭、空闲阈值被挡住、触发/取消/跳过、守卫、关机命令、挂起判定。日志使用 UTC 时间。
- 如果设置了 `stateFile`，以上文件使用其所在目录。

### 精确查看当前判定

```text
/idle-shutdown status
```

命令自身不会计入对话活动，不会打断倒计时。

## 等待用户回答/批准时一直不关机

会话正在等待你回答问题、确认计划或批准工具时，Agent 驱动的步骤仍未结束，所以默认会被视为忙碌，空闲关机不会触发。这是保守行为，避免把真正等待用户决策的任务跳过。

如果希望无人值守时也不等待这些回答，在 **设置 → 空闲关机** 打开 **“等待用户回答/批准时也视作空闲”**（配置键 `waitingForUserCountsAsIdle: true`）：

- `ask_user_question` 与 `exit_plan_mode` 的未返回 `tool/call` 会被跟踪；
- `approval/asked` 与 `approval/decided` 之间会视为等待审批；
- 最后事件为 `assistant/message` 的等待回合也会在开关开启时直接视作空闲；
- 空闲计时仍从最后一次会话活动开始；一旦用户回答/批准，新的会话事件会取消已经开始的倒计时；
- 后台任务、终端活动和排队输入仍然会阻止关机，不会因这个开关被跳过。

开关默认关闭。打开后如果仍然不关机，查看状态文件 `activeReasons` 是否包含 `job:`、`terminal:`、`pending-input:`，或该 Agent 的 `pendingUserWait` / `waitingForUser` 是否仍为 `true`；同时确认当前窗口（`inWindow`）和总开关（`armed`）。

## 打开了“立即生效”但仍然不关机

立即生效只忽略时间段，不会忽略活跃对话、后台任务、终端活动和排队输入。查看状态文件 `activeReasons`：如果包含 `job:`、`terminal:`、`pending-input:` 或 `running-step:`，仍然不会触发；等这些工作结束后、所有对话再空闲 `idleMinutes`，插件才会倒计时。该模式和总开关在成功提交后会自动关闭；如果取消倒计时，它会保持开启。

## 安装与更新

### `connection to github.com timed out after 5000ms`

安装器在下载前用普通 HTTPS 探测 `github.com`。有些网络里 `github.com` / `raw.githubusercontent.com` 不可达，但 `codeload.github.com` 和 `api.github.com` 可达。此时不要粘贴仓库首页 URL，改用 GitHub 打包地址：

```text
https://codeload.github.com/laose66/dsh-idle-shutdown/tar.gz/refs/heads/main
```

固定版本可把 `refs/heads/main` 换成已有版本标签（例如 `refs/tags/v2.3.7`）。通过“发现”市场安装等价于 `github:owner/repo`，同样受 `github.com` 可达性影响；从本地目录或已下载的 tarball 安装可绕过。

### `ERR_PNPM_EPERM ... rename ...dsh-idle-shutdown_tmp_...`

这通常表示该路径上还留着上一次“本地目录安装”的 junction（目录联接）。Windows 不允许把目录 rename 到已有的 reparse point 上：

1. 卸载 `dsh-idle-shutdown` bundle；
2. 删除残留的联接：`cmd /c rmdir "<profile>\node_modules\dsh-idle-shutdown"`（**不要**用递归删除，那可能删掉源码目录）；
3. 重新安装。

从“本地目录安装（链接）”切换到“GitHub/npm 安装（复制）”，或反向切换时，先卸载并清理旧的链接/联接，再安装。

### 修改了源码但生效的不是新版

- 通过插件管理器从 GitHub 安装的是**复制副本**，修改源码检出不会自动生效；需要用本地目录安装，或提交后从版本源更新。
- **不要直接修改已安装到 `node_modules` 的副本**：插件管理器在安装/卸载其他插件时可能执行 pnpm 同步，按锁文件把副本恢复成该版本的原始文件，从而覆盖手工修改。这个问题在开发本插件时就真实发生过。
- 修改 Host 代码后需要重新加载插件（例如在插件管理器关闭再启用条目，或重启 DSH）；只刷新页面只更新客户端代码。设置页与标题栏是客户端代码，刷新页面/HMR 后生效。
- 如果更新后页面仍是旧界面，先刷新 DSH 页面；必要时重启 DSH。

### 如何安全演练

临时设置：

```yaml
dryRun: true
idleMinutes: 0.05
warningSeconds: 6
windows:
  - { start: '00:00', end: '23:59', repeat: 'daily' }
```

用 `/idle-shutdown now` 或等待触发，确认日志出现 `trigger`、`dry run: shutdown.exe ...`，然后恢复原配置。`dryRun` 仍会启动唤醒守卫，但**不会执行真正关机**。

## 系统睡眠或 Modern Standby

这是“整晚没有关机”最常见的原因，尤其笔记本在电池供电时。

- `keepAwakeInWindow` 只在 **Windows** 且事件等待/窗口打开时阻止**空闲睡眠**。在窗口开始前如果系统就因空闲进入 Modern Standby，插件不会运行，也就无法触发。
- 合盖、手动睡眠、系统电源策略或其他程序仍可能让系统待机；软件请求不能覆盖所有合盖策略。
- 当前电源方案可以通过 `powercfg /query SCHEME_CURRENT SUB_SLEEP STANDBYIDLE` 查看；例如“交流从不、电池 5 分钟”时，电池供电下系统可能在插件阈值之前先睡。
- 处理方式：
  - 接通电源，或临时把系统睡眠超时调长/设为从不；
  - 如果会合盖，把“合上盖子时执行的操作”设为“不采取任何操作”；
  - 保持设置 `keepAwakeInWindow: true`（Windows）以在窗口内和仅一次等待期间阻止空闲睡眠；
  - 如果不需要等待期间保持唤醒，可以关闭该选项，但要接受可能错过窗口的风险。
- 如果系统日志显示 `Kernel-Power` 506（进入 Modern Standby）、507（退出），且原因为 Idle Timeout / Input Keyboard，说明是系统先睡后醒，不是插件开关没开。日志里反复出现 `the machine was suspended for 120s (wall clock only); the idle clock restarted` 也可能是待机期间的周期唤醒；插件会重置空闲时钟，而不是在睡醒后立刻关机。

## 标题栏按钮点击没反应/不弹清单

- **先关闭 DSH 的设置弹窗**：设置弹窗的模态层会拦截标题栏按钮的鼠标点击。关闭弹窗后再点右上角电源按钮，应弹出多选定时清单。
- 如果按钮已经点亮（开启状态），点击会直接关闭，不弹出清单；再次点击（关闭→开启）才弹。
- 没有配置任何时间段时，开启不会弹复选框，而是提示“开启后全天生效”。
- 如果开关打开但时间段全部失效，状态会显示 `windowsStale: true`，标题栏/设置页会给出警告；重新选择重复方式或启用定时即可。

## 插件索引与市场

- DSH 本身不内置中心商店或索引源；“发现”页读取你添加的索引源。官方说明见 [DSH 插件索引指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/plugin-market.zh.md)。
- `https://whoishuhu.github.io/dsh-plugin-index/index.json` 会根据 GitHub `dsh-plugin` topic 自动收录可安装插件；收录不等于审核，安装前核对确认框来源。
- `dsh-market` 使用社区 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 的精选目录；收录流程见该仓库的 `contributing.md`。这两个索引相互独立。
- 本插件以 `laose66/dsh-idle-shutdown` 为规范上游仓库；新的功能版本需要先合并到上游，索引才会在刷新后显示新版本。

## 外部中止与提交阶段

最后 `closeLeadSeconds` 秒进入不可撤销的提交阶段；Windows 上由系统命令持有截止时间，外部执行 `shutdown /a`、关机被拒绝等情况下会记录 `lastAbort` 或 `lastError`，并在稍后清掉停留的 `committing` 状态。macOS/Linux 到点才执行命令，若命令失败会记录 `lastError`；如果插件进程在 `committing` 阶段退出，命令不会执行。你不需要手动改状态文件；必要时重启插件或查看日志定位。

## 时钟探针

`verify-clock.ps1` 会修改系统时钟并执行 `shutdown /s /t 120`，需要管理员权限；详细说明和风险见 [平台支持](PLATFORMS.md#时钟探针verify-clockps1)。日常排错不需要运行它。
