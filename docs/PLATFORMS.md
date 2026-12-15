# 平台支持

插件本身是纯 Node ESM 代码，Host 只用 `node:fs`、`node:child_process` 和标准定时器；浏览器半边是普通 Web 代码。真正与系统绑定的只有两类操作：**关机命令**和**防休眠**。它们由 `index.js` 里的平台分派表决定。

| 平台 | 关机 | 防休眠 | 实测状态 |
| --- | --- | --- | --- |
| Windows | `shutdown.exe /s /t N`（系统持有截止时间） | PowerShell + `SetThreadExecutionState`，WMI 启动隐藏进程 | **完整实测** |
| macOS | `osascript -e 'tell application "System Events" to shut down'` | `caffeinate -i -t N`（只挡空闲睡眠） | **已适配，未真机验证** |
| Linux | `systemctl poweroff` | `systemd-inhibit --what=sleep --mode=block sleep N` | **已适配，未真机验证** |

## Windows

- 最后 `closeLeadSeconds` 秒由 `shutdown /s /t N` 持有；本进程或 DSH 退出不会丢失截止时间。
- 短时唤醒守卫在提交阶段持有 `ES_SYSTEM_REQUIRED`；长驻守卫在窗口打开和仅一次等待触发期间持有请求。
- 守卫通过 WMI `Win32_Process.Create` 启动，运行在 Electron Job 对象之外；脚本带 stop 文件和 HostPid 检查，Host 退出后自动释放。
- 不请求 `ES_DISPLAY_REQUIRED`，休眠防护不会点亮屏幕。
- 只做空闲关机，不做重启、休眠、睡眠或自定义命令。

## macOS

预期行为与注意点（**未真机验证**，按风险顺序列出）：

1. **没有“系统持有截止时间”**：macOS 没有 `shutdown /t` 等价物，命令在倒计时到点时才执行。插件仍会在最后 `closeLeadSeconds` 秒进入 `committing` 阶段并禁止撤销，随后由插件进程等到 `dueAt` 再执行 `osascript`；如果这时插件进程退出，命令就不会执行。Windows 的截止时间由系统持有，进程退出也不会丢失。
2. **可能弹权限框**：`osascript … to shut down` 走 Apple Event，首次会被“自动化/辅助功能”权限拦一下；用户需要手动允许。如果拒绝或超时，命令失败会记录 `lastError` 并保持 DSH 运行。
3. **关机立刻生效**：Apple Event 一旦被接受，系统立即开始关机，DSH 由该关机关闭。
4. **长驻窗口防休眠未接入**：`keepAwakeInWindow` 的长驻守卫目前只在 Windows 实现；macOS 只使用短时 `caffeinate`。
5. 状态/日志仍在插件目录内的 `.dsh-idle-shutdown/`，自带 `.gitignore`。

## Linux

- 关机使用 `systemctl poweroff`；没有系统持有的倒计时，到点才执行。
- 短时防休眠使用 `systemd-inhibit --what=sleep --mode=block`；长驻窗口防休眠尚未接入。
- 需要会话拥有调用 `systemctl` 的权限；在无 systemd 或受限环境中可能需要按发行版调整。
- **未真机验证**，请先在可恢复的测试环境确认。

## 共用限制

- **系统睡眠/Modern Standby**：`keepAwakeInWindow` 只在 Windows 阻止空闲睡眠；进入待机后插件无法触发。合盖、手动睡眠或系统策略仍可能让机器待机。排查见 [故障排查](TROUBLESHOOTING.md#系统睡眠或-modern-standby)。
- **活跃判定范围**：只看 DSH 内部的对话事件和 Agent 状态，不识系统键鼠活动。
- **最后几秒不可撤销**：所有平台都会在最后 `closeLeadSeconds` 秒进入不可撤销的提交阶段；Windows 由系统命令持有截止时间，macOS/Linux 由插件进程等待到点执行。
- **状态与日志**：Windows/macOS/Linux 均写入插件目录内 `.dsh-idle-shutdown/`；卸载插件时删除。插件目录不可写时退到系统临时目录。
- **长驻守卫多实例隔离**：已知后续改进项；单实例/单 profile 使用不受影响。

## 时钟探针：`verify-clock.ps1`

`verify-clock.ps1`（**需管理员**，因为会临时修改系统时钟）用来确认 `shutdown /t` 的倒计时按墙钟还是单调钟：

1. 下达 `shutdown /s /t 120`；
2. 随后把时钟往回拨 1 小时（不重新下达）；
3. 观察名义截止时间之后机器是否还活着。

结论写入 verdict 文件，所以机器关闭后仍可查看。能存活时脚本会执行 `shutdown /a` 并恢复时钟。**运行前请关闭标题栏开关，不要在日常使用的机器上随意运行。**

时钟探针与平台测试的更多背景见 [故障排查](TROUBLESHOOTING.md) 和 [架构](ARCHITECTURE.md)。
