/**
 * Browser half of `dsh-idle-shutdown`.
 *
 * Owns everything the user touches:
 * - the title-bar button left of the system minimize button: a power switch,
 *   which becomes an undo button while a countdown runs (with a menu to cancel
 *   or to cancel and skip the rest of the current window);
 * - the Settings page that edits the windows (time range, repeat, temporary vs
 *   persistent);
 * - the notification raised when a countdown starts.
 *
 * The Host owns every judgement about conversations, idle time, windows and the
 * power action; this half only reads `GET /idle-shutdown/state` and posts
 * changes to it.
 *
 * @module dsh-idle-shutdown/client
 */
window.__ModuleLoader__.load({
  id: 'dsh-idle-shutdown',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Locale namespace and settings section key. */
    const NS = 'idle-shutdown'
    /** The Host route both halves spell the same way. */
    const STATE_PATH = '/idle-shutdown/state'
    const TITLE_CSS = `
.isw-titlebar {
  position: fixed;
  --isw-caption: var(--dsh-windows-titlebar-height, 40px);
  top: 0;
  right: calc(var(--isw-caption) * 3.45);
  width: calc(var(--isw-caption) * 1.15);
  height: var(--isw-caption);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  pointer-events: auto;
  -webkit-app-region: no-drag;
  z-index: 2147483000;
  transition: background 90ms ease, color 90ms ease;
}
.isw-titlebar svg { width: calc(var(--isw-caption) * 0.4); height: calc(var(--isw-caption) * 0.4); }
.isw-titlebar:hover { background: rgba(255, 255, 255, 0.07); }
.isw-titlebar:active { background: rgba(255, 255, 255, 0.14); }
.isw-titlebar:focus-visible { outline: 1px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.isw-titlebar[data-on='true'] { color: var(--dsw-alias-brand-primary); }
.isw-titlebar[data-on='false'] { color: var(--dsw-alias-label-secondary); }
.isw-titlebar[data-mode='undo'] { color: var(--dsw-alias-state-warn-primary); }
.isw-titlebar[data-committing='true'] { color: var(--dsw-alias-brand-primary); }
.isw-titlebar[data-warn='true'] { color: var(--dsw-alias-state-warn-primary); }
body[data-ds-dark-theme] .isw-titlebar[data-mode='switch'][data-on='true'][data-warn='true'] { color: var(--dsw-alias-state-warn-primary); }
/* The phase shown while the countdown is already in the system hands. */
.isw-titlebar-fill {
  position: absolute;
  left: 6px;
  right: 6px;
  bottom: 3px;
  height: 2px;
  border-radius: 1px;
  background: var(--dsw-alias-brand-primary);
  transform-origin: left center;
  pointer-events: none;
}
.isw-titlebar[data-open='true'] { background: rgba(255, 255, 255, 0.1); }
.isw-titlebar[disabled] { cursor: default; opacity: 0.6; }
.isw-popover {
  position: fixed;
  --isw-caption: var(--dsh-windows-titlebar-height, 40px);
  top: calc(var(--isw-caption) + 6px);
  right: calc(var(--isw-caption) * 3.45);
  width: 260px;
  box-sizing: border-box;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.32);
  z-index: 2147483001;
  pointer-events: auto;
  -webkit-app-region: no-drag;
  font-size: 12px;
  line-height: 1.5;
}
.isw-popover-title { font-weight: 600; margin: 0 0 2px; }
.isw-popover-body { margin: 0 0 8px; color: var(--dsw-alias-label-secondary); }
.isw-popover-actions { display: flex; flex-direction: column; gap: 6px; }
.isw-popover button {
  font: inherit;
  text-align: left;
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
}
.isw-popover button:hover { background: var(--dsw-alias-bg-layer-2); }
.isw-popover button[data-primary='true'] { border-color: var(--dsw-alias-state-warn-primary); }
.isw-popover button:disabled { opacity: 0.5; cursor: default; }
.isw-error { font-size: 12px; color: var(--dsw-alias-state-error-primary); }
.isw-picker-list { display: flex; flex-direction: column; gap: 4px; max-height: 220px; overflow-y: auto; margin: 0 0 8px; }
.isw-picker-row { display: flex; align-items: flex-start; gap: 8px; padding: 5px 6px; border-radius: 6px; cursor: pointer; }
.isw-picker-row:hover { background: var(--dsw-alias-bg-layer-2); }
.isw-picker-row input { margin: 2px 0 0; accent-color: var(--dsw-alias-brand-primary); }
.isw-picker-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.isw-picker-title { font-size: 12px; color: var(--dsw-alias-label-primary); }
.isw-picker-note { font-size: 11px; color: var(--dsw-alias-label-secondary); }
`

    const zh = {
      'loading': '加载中…',
      nav: '空闲关机',
      title: '空闲关机',
      'switch.label': '指定时间段无活跃对话时关闭电脑',
      'switch.on': '已开启',
      'switch.off': '已关闭',
      'titlebar.on': '空闲关机：已开启。点击关闭。',
      'titlebar.off': '空闲关机：已关闭。点击选择要开启的定时。',
      'undo.title': '即将关机',
      'undo.body': '将在 {seconds} 秒后关闭 DSH 并{action}。',
      'undo.cancel': '撤销此次关机',
      'undo.skip': '撤销并跳过本时间段',
      'undo.skipHint': '跳过当前时间段，直到它结束都不会再触发。',
      'undo.noWindow': '本次没有对应的时间段，只能撤销。',
      'undo.tooLate': '已经开始执行，无法撤销。',
      'undo.final': '还剩 {seconds} 秒可撤销，之后最后几秒交给系统关机命令。',
      'committing.title': '正在执行',
      'committing.body': '最后 {seconds} 秒由系统关机命令执行，已无法撤销。',
      'undo.undo': '撤销',
      'notify.title': '空闲关机将在 {seconds} 秒后执行',
      'notify.body': '点击标题栏的撤销按钮可以取消，或跳过本时间段。',
      'windows.title': '允许关机的时间段',
      'windows.hint': '只有落在下列时间段内才可能关机。跨零点直接写，例如 23:00 到 07:00；没有时间段表示全天生效。',
      'timing.title': '触发条件',
      'timing.idle': '空闲等待（分钟）',
      'timing.idleHint': '所有对话持续空闲多久后才开始倒计时，例如 10 表示空闲 10 分钟。最小 0.05（3 秒，仅测试）。',
      'timing.warning': '倒计时（秒）',
      'timing.warningHint': '倒计时期间标题栏按钮会变成撤销按钮，点击可取消或跳过本时间段。',
      'timing.grace': '最后几秒交给系统（不可撤销）',
      'timing.graceHint': '倒计时最后 N 秒会交给系统关机命令，这几秒无法撤销，用来保证 DSH 关闭后关机仍然发生；默认 3 秒。',
      'timing.keepAwake': '等待触发时阻止系统自动休眠',
      'timing.keepAwakeHint': '开启后，在有效时间段内、以及已设置的“仅一次”生效前，保持系统不因空闲而睡眠（不点亮屏幕）。合盖或手动睡眠仍可能让系统休眠；当前仅在 Windows 生效。',
      'timing.waitingAsIdle': '等待用户回答/批准时也视作空闲',
      'timing.waitingAsIdleHint': '开启后，会话在提问、等待计划确认或等待权限批准时不再阻止关机；空闲计时仍从最后一次会话活动开始。后台任务、终端活动和排队输入仍视为忙碌。',
      'timing.ignoreWindows': '立即生效（忽略时间段）',
      'timing.ignoreWindowsHint': '打开后忽略所有已配置的时间段：当前任何时间只要对话空闲达到阈值就进入倒计时。触发一次后会同时关闭此模式和总开关；打开它会同时打开总开关，关闭总开关也会结束此模式。',
      'windows.note.inert': '已失效，重新选择即激活',
      'windows.reactivatePick': '已失效：重新选择重复方式即可重新激活',
      'windows.add': '添加时间段',
      'windows.remove': '删除',
      'windows.start': '开始',
      'windows.end': '结束',
      'windows.repeat': '重复',
      'windows.repeat.daily': '每天',
      'windows.repeat.once': '仅一次',
      'windows.repeat.count': '限次数',
      'windows.count': '次数',
      'windows.persist.persistent': '持久',
      'windows.persist.temporary': '临时',
      'windows.persist.dailyForced': '「每天」固定为持久；改成「仅一次」或「限次数」后可选临时/持久',
      'windows.note.once': '仅一次：{from} → {to}',
      'windows.note.count': '还剩 {remaining} 次',
      'windows.note.used': '已执行过',
      'windows.note.skipped': '本次已跳过，直到 {until}',
      'windows.note.temporary': '执行一次后自动删除',
      'windows.note.persistent': '执行后保留在列表中',
      'windows.empty': '当前没有时间段：全天生效。',
      'windows.enabled': '启用',
      'windows.note.disabled': '已关闭',
      'picker.title': '选择要开启的定时',
      'picker.body': '可以多选；未勾选的定时不会被启用。',
      'picker.confirm': '开启已选定时',
      'picker.empty': '没有配置时间段；开启后全天生效。',
      'picker.required': '至少选择一个定时。',
      'picker.reactivate': '已失效或已跳过，勾选后会重新激活',
      'picker.error': '开启失败',
      'action.save': '保存',
      'action.reset': '还原',
      'action.cancel': '取消',
      'action.restoreDefaults': '还原默认',
      'action.retry': '重新读取',
      'status.title': '当前状态',
      'status.idle': '空闲',
      'status.busy': '有活跃对话',
      'status.window.yes': '在时间段内',
      'status.window.no': '不在时间段内',
      'status.ignoreWindows': '立即生效（忽略时间段）',
      'status.stale': '没有可触发的时间段',
      'status.staleHint': '已开启，但所有时间段都已失效或没有未来可触发的一轮；请重新设置重复方式。',
      'status.next': '下一个时间段在 {minutes} 分钟后开始',
      'status.pending': '倒计时进行中：{seconds} 秒后{action}',
      'status.switchOff': '开关关闭：不会执行任何操作',
      'status.notMonitoring': '未监控（开关关闭时不做任何检查）',
      'status.action.shutdown': '关机',
      'status.action.restart': '重启',
      'status.action.hibernate': '休眠',
      'status.action.sleep': '睡眠',
      'status.action.custom': '执行自定义命令',
      'saved': '已保存',
      'error.load': '无法读取主机状态',
      'error.chunk': '设置页加载失败，请刷新页面后重试',
      'error.save': '保存失败',
    }

    const en = {
      'loading': 'Loading…',
      nav: 'Idle shutdown',
      title: 'Idle shutdown',
      'switch.label': 'Shut the PC down when conversations are idle inside the set windows',
      'switch.on': 'On',
      'switch.off': 'Off',
      'titlebar.on': 'Idle shutdown: on. Click to turn off.',
      'titlebar.off': 'Idle shutdown: off. Click to choose timers to turn on.',
      'undo.title': 'Shutdown pending',
      'undo.body': 'DSH will quit and {action} in {seconds}s.',
      'undo.cancel': 'Cancel this shutdown',
      'undo.skip': 'Cancel and skip this window',
      'undo.skipHint': 'The current window will not fire again until it ends.',
      'undo.noWindow': 'No window applies to this run, so it can only be cancelled.',
      'undo.tooLate': 'Already committing; it can no longer be cancelled.',
      'undo.final': '{seconds}s left to cancel; the last seconds then belong to the system shutdown command.',
      'committing.title': 'Committing',
      'committing.body': 'The last {seconds}s run inside the system shutdown command; it can no longer be cancelled.',
      'undo.undo': 'Undo',
      'notify.title': 'Idle shutdown in {seconds}s',
      'notify.body': 'Use the undo button in the title bar to cancel or to skip this window.',
      'windows.title': 'Windows that allow the power action',
      'timing.title': 'Trigger',
      'timing.idle': 'Idle wait (minutes)',
      'timing.idleHint': 'How long every conversation must stay idle before the countdown starts; 10 means ten idle minutes. Minimum 0.05 (3 s, testing only).',
      'timing.warning': 'Countdown (seconds)',
      'timing.warningHint': 'While it runs, the title-bar button becomes the undo button for cancelling or skipping this window.',
      'timing.grace': 'Final seconds owned by the system',
      'timing.graceHint': 'The last N seconds run inside the system shutdown command, so they can no longer be undone; that is what keeps the action alive once DSH is closed. Default 3 s.',
      'timing.keepAwake': 'Prevent idle sleep while waiting to act',
      'timing.keepAwakeHint': 'Hold the system awake while an eligible window is open or a one-shot occurrence is waiting to start (without lighting the display). Closing the lid or sleeping manually can still suspend it; currently Windows only.',
      'timing.waitingAsIdle': 'Treat waiting for the user as idle',
      'timing.waitingAsIdleHint': 'When on, an agent asking a question, waiting for a plan review, or waiting for approval no longer blocks shutdown. The idle clock still starts from the last activity. Jobs, terminals, and queued input still count as busy.',
      'timing.ignoreWindows': 'Effective immediately (ignore time windows)',
      'timing.ignoreWindowsHint': 'When on, all configured time windows are ignored: the countdown starts whenever the conversations are idle for the idle wait. One successful trigger turns this option and the master switch off; turning this option on also turns the master switch on, and turning the master switch off ends the mode.',
      'windows.note.inert': 'inactive - pick a repeat type to re-activate',
      'windows.reactivatePick': 'Inactive: pick a repeat type to re-activate it',
      'windows.hint': 'The action can only fire inside these ranges. Write an overnight range directly, such as 23:00 to 07:00. No range means all day.',
      'windows.add': 'Add window',
      'windows.remove': 'Remove',
      'windows.start': 'Start',
      'windows.end': 'End',
      'windows.repeat': 'Repeat',
      'windows.repeat.daily': 'Every day',
      'windows.repeat.once': 'Once',
      'windows.repeat.count': 'Limited times',
      'windows.count': 'Times',
      'windows.persist.persistent': 'Persistent',
      'windows.persist.temporary': 'Temporary',
      'windows.persist.dailyForced': 'A daily window is always persistent; switch to Once or Limited times to choose.',
      'windows.note.once': 'Once: {from} → {to}',
      'windows.note.count': '{remaining} use(s) left',
      'windows.note.used': 'Already used',
      'windows.note.skipped': 'Skipped until {until}',
      'windows.note.temporary': 'Removed after it fires once',
      'windows.note.persistent': 'Kept after it fires',
      'windows.empty': 'No windows: the action may fire all day.',
      'windows.enabled': 'Enabled',
      'windows.note.disabled': 'Off',
      'picker.title': 'Choose timers to turn on',
      'picker.body': 'Select one or more; unchecked timers stay off.',
      'picker.confirm': 'Turn on selected',
      'picker.empty': 'No timers configured; turning on enables all day.',
      'picker.required': 'Select at least one timer.',
      'picker.reactivate': 'Expired or skipped; checking it re-activates it',
      'picker.error': 'Could not turn on',
      'action.save': 'Save',
      'action.reset': 'Reset',
      'action.cancel': 'Cancel',
      'action.restoreDefaults': 'Restore defaults',
      'action.retry': 'Retry',
      'status.title': 'Current state',
      'status.idle': 'idle',
      'status.busy': 'conversation active',
      'status.window.yes': 'inside a window',
      'status.window.no': 'outside every window',
      'status.ignoreWindows': 'immediate mode (time windows ignored)',
      'status.stale': 'no window can fire',
      'status.staleHint': 'The switch is on, but every window is expired or has no future occurrence; pick a repeat type again to re-activate it.',
      'status.next': 'the next window opens in {minutes} min',
      'status.pending': 'countdown running: {action} in {seconds}s',
      'status.switchOff': 'switch off: nothing will happen',
      'status.notMonitoring': 'not monitoring (nothing runs while the switch is off)',
      'status.action.shutdown': 'shut down',
      'status.action.restart': 'restart',
      'status.action.hibernate': 'hibernate',
      'status.action.sleep': 'sleep',
      'status.action.custom': 'run the custom command',
      'saved': 'Saved',
      'error.load': 'Cannot read the Host state',
      'error.chunk': 'The settings page failed to load; refresh to retry',
      'error.save': 'Could not save',
    }

    /** Read the Host snapshot (the route also reports its revision). */
    const readState = async () => {
      const response = await fetch(STATE_PATH, { cache: 'no-store' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const body = await response.json()
      return body?.state ?? body
    }

    /**
     * One long-poll stream shared by every mounted consumer.
     *
     * The Host holds each request for up to 25 seconds and answers the moment
     * something changes, so the page needs no polling loop and reacts at once
     * when the switch is flipped elsewhere (a command, another window). While a
     * countdown runs the wait shrinks so the seconds stay live.
     */
    const streamListeners = new Set()
    let streamSnapshot = null
    /** Make a snapshot current for every consumer and notify them immediately. */
    const publishState = (next) => {
      streamSnapshot = next
      for (const listener of [...streamListeners]) listener(next)
    }
    // Mirrors the Host's two revisions; a request holds until either moves.
    let streamRevisions = { config: -1, runtime: -1 }
    let streamRunning = false
    let streamController = null
    let streamFailures = 0
    let streamNoRevision = false

    const streamDelay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

    const streamOnce = async (waitMs) => {
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      streamController = controller
      let timedOut = false
      const guard = controller === null ? null : setTimeout(() => {
        timedOut = true
        controller.abort()
      }, waitMs + 5000)
      try {
        const response = await fetch(
          `${STATE_PATH}?wait=${waitMs}&sinceConfig=${streamRevisions.config}&sinceRuntime=${streamRevisions.runtime}`,
          { cache: 'no-store', signal: controller?.signal },
        )
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const body = await response.json()
        const next = body?.state ?? body
        const nextRevision = body?.revision ?? {}
        const config = Number(nextRevision.config)
        const runtime = Number(nextRevision.runtime)
        streamNoRevision = !Number.isFinite(config) || !Number.isFinite(runtime)
        if (!streamNoRevision) streamRevisions = { config, runtime }
        streamFailures = 0
        publishState(next)
        return true
      } catch (error) {
        if (timedOut || error?.name === 'AbortError') return true
        streamFailures = Math.min(5, streamFailures + 1)
        return false
      } finally {
        if (guard !== null) clearTimeout(guard)
        streamController = null
      }
    }

    const streamLoop = async () => {
      if (streamRunning) return
      streamRunning = true
      while (streamListeners.size > 0) {
        const hidden = typeof document !== 'undefined' && document.visibilityState !== 'visible'
        const pendingNow = streamSnapshot?.pending !== null && streamSnapshot?.pending !== undefined
        // Two failures in a row mean long-polling is not viable here (a proxy or
        // the fetch layer cutting the request), so fall back to plain polling.
        const waitMs = streamFailures >= 2 ? 0 : pendingNow ? 1500 : hidden ? 60_000 : 25_000
        const ok = await streamOnce(waitMs)
        if (!ok) await streamDelay(Math.min(30_000, 1000 * 2 ** streamFailures))
        // Without a revision the Host answers at once; keep the loop gentle.
        else if (streamNoRevision || streamFailures >= 2) await streamDelay(streamFailures >= 2 ? 15_000 : 5000)
      }
      streamRunning = false
    }

    /** Subscribe to live Host snapshots; returns the unsubscribe function. */
    const subscribeState = (listener) => {
      streamListeners.add(listener)
      if (streamSnapshot !== null) listener(streamSnapshot)
      if (!streamRunning) streamLoop()
      return () => {
        streamListeners.delete(listener)
        if (streamListeners.size === 0 && streamController !== null) streamController.abort?.()
      }
    }

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && streamController !== null) streamController.abort?.()
      })
    }

    /** Persist a change and return the Host's refreshed snapshot. */
    const writeState = async (patch) => {
      const response = await fetch(STATE_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok || payload?.ok !== true) {
        throw new Error(payload?.error ?? `HTTP ${response.status}`)
      }
      const state = payload.state
      // Settings and the title-bar button are separate consumers of this shared
      // store. Do not make the switch wait for the next long-poll round trip
      // before it reflects a write this request just committed.
      publishState(state)
      return state
    }

    // -- shared timer helpers (title-bar picker and Settings page) -----------
    /** The power glyph of the switch state. */
    const pad2 = (value) => String(value).padStart(2, '0')
    const localDateKey = (date) =>
      `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
    const parseDateKey = (key) => {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key ?? ''))
      if (match === null) return null
      const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      return date.getFullYear() === Number(match[1]) &&
        date.getMonth() === Number(match[2]) - 1 &&
        date.getDate() === Number(match[3])
        ? date
        : null
    }
    const parseHM = (value) => {
      const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value ?? ''))
      return match === null ? null : [Number(match[1]), Number(match[2])]
    }
    /** End of the occurrence that starts on `dateKey` (mirrors the Host). */
    const occurrenceEnd = (window, dateKey) => {
      const base = parseDateKey(dateKey)
      const start = parseHM(window.start)
      const end = parseHM(window.end)
      if (base === null || start === null || end === null) return null
      const startAt = new Date(base.getTime())
      startAt.setHours(start[0], start[1], 0, 0)
      const endAt = new Date(base.getTime())
      endAt.setHours(end[0], end[1], 0, 0)
      if (endAt.getTime() <= startAt.getTime()) endAt.setDate(endAt.getDate() + 1)
      return endAt
    }
    const repeatOf = (window) => (window.repeat === 'today' ? 'once' : window.repeat)
    /** Next/current occurrence's start date, the alarm-like anchor. */
    const nextOccurrenceKey = (window, now = new Date()) => {
      const base = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      for (const offset of [-1, 0, 1]) {
        const day = new Date(base.getTime())
        day.setDate(day.getDate() + offset)
        const key = localDateKey(day)
        const end = occurrenceEnd(window, key)
        if (end !== null && end.getTime() > now.getTime()) return key
      }
      return localDateKey(base)
    }
    const windowInert = (window) => {
      const repeat = repeatOf(window)
      if (repeat === 'once') {
        if (window.used) return true
        const end = occurrenceEnd(window, window.date)
        if (end === null || Date.now() >= end.getTime()) return true
      }
      if (repeat === 'count' && (window.remaining ?? 0) <= 0) return true
      return typeof window.skipUntil === 'string' && Date.parse(window.skipUntil) > Date.now()
    }
    /** A persistent row that still exists but can no longer fire. */
    const windowStale = (window) => window.persistent === true && windowInert(window)
    /**
     * Bring an inert row back to life through its own controls.
     *
     * Re-picking a repeat type is the re-activation: "once" anchors to the next/
     * current occurrence and clears the used mark, "count" gets a fresh quota,
     * "daily" stays daily with a fresh baseline, and either way the skip is
     * dropped. This mirrors the Host's `reactivateWindow`.
     */
    const rearm = (window, repeat, extra = {}) => {
      const target = repeat === 'today' ? 'once' : repeat
      const next = { start: window.start, end: window.end, repeat: target, persistent: true, enabled: true }
      if (target === 'once') {
        next.date = nextOccurrenceKey(window, new Date())
        next.used = false
      } else if (target === 'count') {
        const wanted = Number(extra.remaining ?? window.remaining ?? 1)
        next.remaining = Math.max(1, Math.floor(Number.isFinite(wanted) ? wanted : 1))
      }
      return next
    }
    /** Short repeat label for a timer row in the title-bar picker. */
    const repeatLabel = (t, window) => {
      const repeat = repeatOf(window)
      if (repeat === 'once') return `${t('windows.repeat.once')}${window.date ? ` ${window.date}` : ''}`
      if (repeat === 'count') return `${t('windows.repeat.count')} ${window.remaining ?? 0}`
      return t('windows.repeat.daily')
    }

    /** The power glyph of the switch state. */
    function PowerGlyph({ on }) {
      return h(
        'svg',
        { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false },
        h('path', { d: 'M8 1.6v6', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
        h('path', {
          d: 'M4.7 4.3a4.9 4.9 0 1 0 6.6 0',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          opacity: on ? 1 : 0.75,
        }),
      )
    }

    /** The undo glyph shown while a countdown runs. */
    function UndoGlyph() {
      return h(
        'svg',
        { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false },
        h('path', {
          d: 'M3.2 7.4h6.1a3.3 3.3 0 1 1 0 6.6H6.6',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M5.6 4.4 2.8 7.4l2.8 2.9',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    /** The action's human name for notifications and the popover. */
    const actionLabel = (t, action) => {
      if (action === 'shutdown') return t('status.action.shutdown')
      if (action === 'restart') return t('status.action.restart')
      if (action === 'hibernate') return t('status.action.hibernate')
      if (action === 'sleep') return t('status.action.sleep')
      return t('status.action.custom')
    }

    /** One-line human summary of the Host snapshot. */
    function describe(t, snapshot) {
      const parts = [snapshot.active ? t('status.busy') : t('status.idle')]
      const ignoreWindows = snapshot.config?.ignoreWindows === true
      parts.push(ignoreWindows ? t('status.ignoreWindows') : snapshot.inWindow ? t('status.window.yes') : t('status.window.no'))
      if (!snapshot.armed) parts.push(t('status.switchOff'))
      if (snapshot.windowsStale) parts.push(t('status.stale'))
      if (snapshot.pending) {
        parts.push(t('status.pending').replace('{seconds}', String(snapshot.pending.remainingSeconds)).replace('{action}', actionLabel(t, snapshot.pending.action)))
      }
      return parts.join(' · ')
    }

    /**
     * Title-bar control: a power switch, or the undo button plus its menu while
     * a countdown runs.
     */
    function TitleBarButton({ t }) {
      const [snapshot, setSnapshot] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [menuOpen, setMenuOpen] = React.useState(false)
      const [picker, setPicker] = React.useState(null)
      const [pickerError, setPickerError] = React.useState(null)
      const pickerOpen = picker !== null
      const pickerSaveCount = React.useRef(null)
      const notifiedRef = React.useRef(null)

      // One shared long-poll stream feeds this switch and the Settings page.
      React.useEffect(() => subscribeState((next) => setSnapshot(next)), [])

      // Raise one system notification per countdown.
      React.useEffect(() => {
        const pending = snapshot?.pending
        if (!pending) {
          notifiedRef.current = null
          return
        }
        const key = pending.dueAt
        if (notifiedRef.current === key) return
        notifiedRef.current = key
        try {
          if (typeof Notification === 'undefined') return
          if (Notification.permission === 'default') Notification.requestPermission().catch(() => {})
          if (Notification.permission !== 'granted') return
          const note = new Notification(t('notify.title').replace('{seconds}', String(pending.remainingSeconds)), {
            body: t('notify.body'),
            silent: false,
          })
          note.onclick = () => window.focus()
        } catch {
          // A missing notification permission is not an error worth surfacing.
        }
      }, [snapshot, t])

      // Close the undo menu or the timer picker on an outside press or Escape.
      React.useEffect(() => {
        if (!menuOpen && !pickerOpen) return
        const close = () => {
          setMenuOpen(false)
          setPicker(null)
          setPickerError(null)
        }
        const onDown = (event) => {
          if (event.target instanceof Element && event.target.closest('.isw-popover') !== null) return
          if (event.target instanceof Element && event.target.closest('.isw-titlebar') !== null) return
          close()
        }
        const onKey = (event) => {
          if (event.key === 'Escape') close()
        }
        document.addEventListener('mousedown', onDown)
        document.addEventListener('keydown', onKey)
        return () => {
          document.removeEventListener('mousedown', onDown)
          document.removeEventListener('keydown', onKey)
        }
      }, [menuOpen, pickerOpen])

      const styleElement = React.useMemo(() => h('style', null, TITLE_CSS), [])
      const pending = snapshot?.pending ?? null
      // The last seconds belong to the system command: from that point the undo
      // button turns back into the switch, and the phase is shown as progress.
      const canCancel = pending !== null && pending.canCancel === true
      const committing = pending !== null && !canCancel
      const mode = canCancel ? 'undo' : 'switch'
      const on = snapshot?.armed === true
      const windowsStale = snapshot?.windowsStale === true

      // A picker only belongs to the off → on transition. If another client or
      // the Host turns the switch on / starts a countdown, drop the draft.
      React.useEffect(() => {
        if (on || pending !== null) {
          setPicker(null)
          setPickerError(null)
        }
      }, [on, pending])

      // A host-side configuration save (from Settings, a command, or another
      // client) invalidates the picker's draft. Close it instead of confirming
      // a stale whole-window list over the newer configuration.
      React.useEffect(() => {
        if (picker === null) return
        if ((snapshot?.saveCount ?? 0) !== pickerSaveCount.current) {
          setPicker(null)
          setPickerError(null)
        }
      }, [snapshot?.saveCount, picker])

      // The stream only moves on state changes, so the final seconds get a local
      // tick: the progress (and any remaining-seconds text) keeps moving without
      // asking the Host anything.
      const [clockAt, setClockAt] = React.useState(() => Date.now())
      const dueAt = pending === null ? null : Date.parse(pending.dueAt)
      React.useEffect(() => {
        if (dueAt === null || Number.isNaN(dueAt)) return undefined
        const timer = setInterval(() => setClockAt(Date.now()), 500)
        return () => clearInterval(timer)
      }, [dueAt])
      const secondsLeft =
        dueAt === null || Number.isNaN(dueAt) ? 0 : Math.max(0, Math.round((dueAt - clockAt) / 1000))
      const graceSeconds = committing ? Math.max(1, Number(pending.graceSeconds) || 0) : 0
      const progress = graceSeconds > 0 ? Math.min(1, Math.max(0, secondsLeft / graceSeconds)) : 0

      // A phase change invalidates the undo menu it was opened for.
      React.useEffect(() => {
        if (!canCancel) setMenuOpen(false)
      }, [canCancel])

      const toggleSwitch = async () => {
        if (busy || snapshot === null || !on) return
        setBusy(true)
        try {
          setSnapshot(await writeState({ armed: false }))
        } catch {
          // Keep showing the last known truth.
        } finally {
          setBusy(false)
        }
      }

      /** Off → on opens a multi-select of the configured timers. */
      const openPicker = () => {
        if (busy || snapshot === null) return
        setMenuOpen(false)
        setPickerError(null)
        pickerSaveCount.current = snapshot.saveCount ?? 0
        setPicker((snapshot.windows ?? []).map((window) => ({ ...window, enabled: window.enabled !== false })))
      }

      const togglePicked = (index) => {
        setPickerError(null)
        setPicker((current) =>
          current === null
            ? current
            : current.map((window, at) =>
                at === index ? { ...window, enabled: window.enabled === false } : window,
              ),
        )
      }

      const confirmPicker = async () => {
        if (busy || picker === null) return
        if (picker.length > 0 && !picker.some((window) => window.enabled !== false)) {
          setPickerError(t('picker.required'))
          return
        }
        setBusy(true)
        setPickerError(null)
        try {
          // Selecting a row that has already expired acts like re-activating it
          // from Settings: a new occurrence / quota is issued before arming.
          const windows = picker.map((window) => {
            if (window.enabled === false) return window
            return windowInert(window) ? rearm(window, repeatOf(window)) : window
          })
          const patch = picker.length === 0 ? { armed: true } : { armed: true, windows }
          setSnapshot(await writeState(patch))
          setPicker(null)
        } catch (reason) {
          setPickerError(`${t('picker.error')}: ${reason instanceof Error ? reason.message : String(reason)}`)
        } finally {
          setBusy(false)
        }
      }

      const sendCommand = async (command) => {
        if (busy) return
        setBusy(true)
        try {
          setSnapshot(await writeState({ command }))
          setMenuOpen(false)
        } catch {
          // The Host answers 409 when the commit already started; refresh then.
          try {
            setSnapshot(await readState())
          } catch {}
        } finally {
          setBusy(false)
        }
      }

      const caption =
        snapshot === null
          ? undefined
          : canCancel
            ? `${t('undo.title')} · ${describe(t, snapshot)}`
            : committing
              ? `${t('committing.title')} · ${t('committing.body').replace('{seconds}', String(secondsLeft))}`
              : `${t(on ? 'titlebar.on' : 'titlebar.off')}\n${describe(t, snapshot)}`

      return h(
        React.Fragment,
        null,
        styleElement,
        h(
          'button',
          {
            type: 'button',
            key: 'button',
            className: 'isw-titlebar',
            'data-on': on ? 'true' : 'false',
            'data-mode': mode,
            'data-committing': committing ? 'true' : 'false',
            'data-open': menuOpen || pickerOpen ? 'true' : 'false',
            'data-warn': windowsStale && on && mode === 'switch' ? 'true' : 'false',
            'aria-pressed': mode === 'switch' ? on : menuOpen,
            'aria-label': mode === 'switch' ? t('switch.label') : t('undo.undo'),
            title: caption,
            disabled: busy || snapshot === null,
            onClick: () => {
              if (mode === 'undo') setMenuOpen((open) => !open)
              else if (pickerOpen) {
                setPicker(null)
                setPickerError(null)
              } else if (on) toggleSwitch()
              else openPicker()
            },
          },
          mode === 'undo' ? h(UndoGlyph) : h(PowerGlyph, { on }),
          // Even though the button is a switch again, the phase stays visible.
          committing
            ? h('span', {
                className: 'isw-titlebar-fill',
                style: { transform: `scaleX(${Math.max(0, Math.min(1, progress)).toFixed(3)})` },
              })
            : null,
        ),
        menuOpen && pending !== null
          ? h(
              'div',
              { className: 'isw-popover', key: 'menu' },
              h('p', { className: 'isw-popover-title' }, t('undo.title')),
              h(
                'p',
                { className: 'isw-popover-body' },
                t('undo.body')
                  .replace('{seconds}', String(pending.remainingSeconds))
                  .replace('{action}', actionLabel(t, pending.action)),
              ),
              // The tail of the countdown belongs to the system command and can no
              // longer be taken back; say so before the undo button stops working.
              pending.graceSeconds > 0
                ? h(
                    'p',
                    { className: 'isw-popover-body' },
                    pending.canCancel
                      ? t('undo.final').replace('{seconds}', String(pending.cancelSeconds ?? 0))
                      : t('undo.tooLate'),
                  )
                : null,
              h(
                'div',
                { className: 'isw-popover-actions' },
                h(
                  'button',
                  { type: 'button', 'data-primary': 'true', disabled: busy || !pending.canCancel, onClick: () => sendCommand('cancel') },
                  t('undo.cancel'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    disabled: busy || !pending.canCancel || pending.window === null,
                    title: pending.window === null ? t('undo.noWindow') : t('undo.skipHint'),
                    onClick: () => sendCommand('skip'),
                  },
                  t('undo.skip'),
                ),
                pending.canCancel ? null : h('span', { className: 'isw-hint' }, t('undo.tooLate')),
              ),
            )
          : null,
        pickerOpen
          ? h(
              'div',
              { className: 'isw-popover', key: 'picker' },
              h('p', { className: 'isw-popover-title' }, t('picker.title')),
              picker.length === 0
                ? h('p', { className: 'isw-popover-body' }, t('picker.empty'))
                : h(
                    React.Fragment,
                    null,
                    h('p', { className: 'isw-popover-body' }, t('picker.body')),
                    h(
                      'div',
                      { className: 'isw-picker-list' },
                      picker.map((window, index) =>
                        h(
                          'label',
                          { className: 'isw-picker-row', key: `picker-${index}` },
                          h('input', {
                            type: 'checkbox',
                            checked: window.enabled !== false,
                            onChange: () => togglePicked(index),
                          }),
                          h(
                            'span',
                            { className: 'isw-picker-text' },
                            h('span', { className: 'isw-picker-title' }, `${window.start}–${window.end}`),
                            h(
                              'span',
                              { className: 'isw-picker-note' },
                              `${repeatLabel(t, window)}${windowInert(window) ? ` · ${t('picker.reactivate')}` : ''}`,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
              pickerError ? h('p', { className: 'isw-error' }, pickerError) : null,
              h(
                'div',
                { className: 'isw-popover-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    'data-primary': 'true',
                    disabled: busy || (picker.length > 0 && !picker.some((window) => window.enabled !== false)),
                    onClick: confirmPicker,
                  },
                  t('picker.confirm'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    disabled: busy,
                    onClick: () => {
                      setPicker(null)
                      setPickerError(null)
                    },
                  },
                  t('action.cancel'),
                ),
              ),
            )
          : null,
      )
    }

    /**
     * The action bar, pinned to the bottom of the panel that scrolls this page.
     *
     * `position: sticky` is not reliable here: the element that scrolls is the
     * settings column above this section, not the section itself. Measuring that
     * column and pinning with `position: fixed` keeps the bar still while the
     * content scrolls, whatever the column contains. A spacer keeps the last
     * rows reachable behind it.
     *
     * The pin is recomputed only when the geometry actually changes, so drag
     * scrolling costs a few `getBoundingClientRect` reads and no re-renders.
     */
function createSettingsPage({ React, h, subscribeState, readState, writeState, actionLabel }) {
    /** Track whether an element is actually on screen. */
    function useOnScreen(ref) {
    const [onScreen, setOnScreen] = React.useState(true)
    React.useEffect(() => {
      const node = ref.current
      if (!node || typeof IntersectionObserver === 'undefined') return
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) setOnScreen(entry.isIntersecting)
        },
        { threshold: 0 },
      )
      observer.observe(node)
      return () => observer.disconnect()
    }, [ref])
    return onScreen
    }

    const PAGE_CSS = `
.isw-page { display: flex; flex-direction: column; gap: 18px; padding: 4px 0 24px; color: var(--dsw-alias-label-primary); }
.isw-title { margin: 0; font-size: 14px; font-weight: 600; }
.isw-hint { margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); white-space: pre-line; }
.isw-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.isw-label { font-size: 13px; }
.isw-check { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--dsw-alias-label-primary); cursor: pointer; }
.isw-check input { margin: 0; accent-color: var(--dsw-alias-brand-primary); }
.isw-windows { display: flex; flex-direction: column; gap: 10px; }
.isw-window {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
}
.isw-window[data-inert='true'] { opacity: 0.62; }
.isw-note { flex-basis: 100%; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.isw-input, .isw-select {
  font: inherit;
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 6px;
  padding: 4px 8px;
  color-scheme: light dark;
}
.isw-select { padding: 4px 6px; }
.isw-count { width: 56px; }
.isw-button {
  font: inherit;
  font-size: 12px;
  color: var(--dsw-alias-label-primary);
  background: transparent;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  padding: 4px 10px;
  cursor: pointer;
}
.isw-button:hover { background: var(--dsw-alias-bg-layer-2); }
.isw-button:disabled { opacity: 0.5; cursor: default; }
.isw-button[data-primary='true'] {
  color: var(--dsw-alias-bg-base);
  background: var(--dsw-alias-label-primary);
  border-color: var(--dsw-alias-label-primary);
}
.isw-button[data-primary='true']:hover { background: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-label-secondary); }
.isw-switch {
  position: relative;
  width: 40px;
  height: 22px;
  border-radius: 11px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  cursor: pointer;
  padding: 0;
}
.isw-switch[aria-checked='true'] { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.isw-knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--dsw-alias-label-primary);
  transition: transform 120ms ease;
}
.isw-switch[aria-checked='true'] .isw-knob { transform: translateX(18px); background: var(--dsw-alias-bg-base); }
.isw-error { font-size: 12px; color: var(--dsw-alias-state-error-primary); }
.isw-saved { font-size: 12px; color: var(--dsw-alias-state-success-primary); }
.isw-message { margin: 2px 0; }
.isw-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  z-index: 5;
  padding: 8px 0 10px;
  margin-top: 4px;
  background: transparent;
}
.isw-footer[data-sticky='true'] { position: sticky; bottom: 0; }
.isw-footer-spacer { flex: 1 1 auto; }
`

    function ActionBar({ children }) {
    const barRef = React.useRef(null)
    const [pinned, setPinned] = React.useState(null)

    React.useLayoutEffect(() => {
      const bar = barRef.current
      if (!bar) return
      /** First opaque background color up the ancestor chain. */
      const surfaceOf = (start) => {
        for (let node = start; node && node !== document.documentElement; node = node.parentElement) {
          const color = getComputedStyle(node).backgroundColor
          if (color && color !== 'transparent' && color !== 'rgba(0, 0, 0, 0)') return color
        }
        return 'transparent'
      }
      // A transformed ancestor makes `fixed` relative to that ancestor
      // instead of the viewport, so fall back to the sticky layout there.
      let transformed = false
      for (let node = bar.parentElement; node && node !== document.body; node = node.parentElement) {
        if (getComputedStyle(node).transform !== 'none') {
          transformed = true
          break
        }
      }
      let scroller = bar.parentElement
      while (scroller && scroller !== document.body && scroller !== document.documentElement) {
        const style = getComputedStyle(scroller)
        // The panel's content column scrolls only once the content grows
        // past it, so its `overflow-y` is the real signal — never the current
        // scrollHeight, which changes as the user adds rows.
        if (/(auto|scroll|overlay)/.test(style.overflowY) && scroller.clientHeight > 0) break
        scroller = scroller.parentElement
      }
      if (transformed || !scroller || scroller === document.body || scroller === document.documentElement) {
        const background = surfaceOf(bar.parentElement)
        setPinned({ mode: 'sticky', height: bar.offsetHeight, background, style: { background } })
        return
      }
      const background = surfaceOf(scroller)
      let signature = ''
      const update = () => {
        const root = bar.parentElement
        if (root === null) return
        const box = root.getBoundingClientRect()
        const rail = scroller.getBoundingClientRect()
        const bottom = Math.max(0, window.innerHeight - rail.bottom)
        const next = `${Math.round(box.left)}|${Math.round(box.width)}|${Math.round(bottom)}`
        if (next === signature) return
        signature = next
        setPinned({
          mode: 'fixed',
          height: bar.offsetHeight,
          background,
          style: {
            position: 'fixed',
            left: `${box.left}px`,
            width: `${box.width}px`,
            bottom: `${bottom}px`,
            background,
          },
        })
      }
      update()
      scroller.addEventListener('scroll', update, { passive: true })
      window.addEventListener('resize', update)
      const observer = new ResizeObserver(update)
      observer.observe(scroller)
      if (bar.parentElement instanceof Element) observer.observe(bar.parentElement)
      return () => {
        scroller.removeEventListener('scroll', update)
        window.removeEventListener('resize', update)
        observer.disconnect()
      }
    }, [])

    return h(
      React.Fragment,
      null,
      h(
        'div',
        {
          key: 'bar',
          ref: barRef,
          className: 'isw-footer',
          'data-sticky': pinned?.mode === 'sticky' ? 'true' : 'false',
          style: pinned?.style ?? undefined,
        },
        children,
      ),
      h('span', {
        key: 'spacer',
        style: { display: 'block', height: pinned ? `${pinned.height + 14}px` : '0px' },
      }),
    )
    }

    /** Settings page: the switch plus the window editor. */
    function SettingsPage({ t }) {
    const [snapshot, setSnapshot] = React.useState(null)
    const [windows, setWindows] = React.useState([])
    const [windowsDirty, setWindowsDirty] = React.useState(false)
    const [armed, setArmed] = React.useState(true)
    const [idleMinutes, setIdleMinutes] = React.useState(30)
    const [warningSeconds, setWarningSeconds] = React.useState(60)
    // The last seconds belong to the OS command itself: they cannot be undone.
    const [closeLeadSeconds, setCloseLeadSeconds] = React.useState(3)
    const [keepAwakeInWindow, setKeepAwakeInWindow] = React.useState(true)
    const [waitingForUserCountsAsIdle, setWaitingForUserCountsAsIdle] = React.useState(false)
    const [ignoreWindows, setIgnoreWindows] = React.useState(false)
    const [error, setError] = React.useState(null)
    const [saved, setSaved] = React.useState(false)
    const [busy, setBusy] = React.useState(false)

    const applyStatus = React.useCallback((next) => {
      setSnapshot(next)
      setArmed(next.armed === true)
      const timing = next.config ?? {}
      if (typeof timing.keepAwakeInWindow === 'boolean') setKeepAwakeInWindow(timing.keepAwakeInWindow)
      if (typeof timing.waitingForUserCountsAsIdle === 'boolean') {
        setWaitingForUserCountsAsIdle(timing.waitingForUserCountsAsIdle)
      }
      if (typeof timing.ignoreWindows === 'boolean') setIgnoreWindows(timing.ignoreWindows)
      // The title-bar picker can change the window list while Settings is
      // mounted. Refresh the draft only while the user has not touched it, so a
      // later Save cannot silently undo the picker's selection.
      if (!windowsDirty && Array.isArray(next.windows)) {
        const incoming = next.windows
        setWindows((current) =>
          JSON.stringify(current) === JSON.stringify(incoming)
            ? current
            : incoming.map((window) => ({ ...window })),
        )
      }
      setError(null)
    }, [windowsDirty])

    const applyAll = React.useCallback((next) => {
      setSnapshot(next)
      setArmed(next.armed === true)
      setWindows(Array.isArray(next.windows) ? next.windows.map((window) => ({ ...window })) : [])
      setWindowsDirty(false)
      const timing = next.config ?? {}
      if (Number.isFinite(Number(timing.idleMinutes))) setIdleMinutes(Number(timing.idleMinutes))
      if (Number.isFinite(Number(timing.warningSeconds))) setWarningSeconds(Number(timing.warningSeconds))
      if (Number.isFinite(Number(timing.closeLeadSeconds))) setCloseLeadSeconds(Number(timing.closeLeadSeconds))
      if (typeof timing.keepAwakeInWindow === 'boolean') setKeepAwakeInWindow(timing.keepAwakeInWindow)
      if (typeof timing.waitingForUserCountsAsIdle === 'boolean') {
        setWaitingForUserCountsAsIdle(timing.waitingForUserCountsAsIdle)
      }
      if (typeof timing.ignoreWindows === 'boolean') setIgnoreWindows(timing.ignoreWindows)
      setError(null)
    }, [])

    // The page stays mounted while another settings section is shown, so the
    // timers run only while this one is actually on screen.
    const pageRef = React.useRef(null)
    const onScreen = useOnScreen(pageRef)
    const styleElement = React.useMemo(() => h('style', null, PAGE_CSS), [])

    // The page subscribes only while it is on screen; the shared stream keeps
    // running for the title-bar switch meanwhile.
    const loadedRef = React.useRef(false)
    const applyAllRef = React.useRef(applyAll)
    const applyStatusRef = React.useRef(applyStatus)
    applyAllRef.current = applyAll
    applyStatusRef.current = applyStatus
    // Keep this subscription alive across window edits. `applyStatus` changes
    // with windowsDirty; depending on it would re-subscribe and replay the
    // cached snapshot, which can predate an armed toggle saved a moment ago.
    React.useEffect(() => {
      if (!onScreen) return undefined
      return subscribeState((next) => {
        if (!loadedRef.current) {
          loadedRef.current = true
          applyAllRef.current(next)
          return
        }
        applyStatusRef.current(next)
      })
    }, [onScreen])

    const reload = () => {
      setError(null)
      readState()
        .then((next) => applyAll(next))
        .catch((reason) => setError(`${t('error.load')}: ${reason instanceof Error ? reason.message : String(reason)}`))
    }

    const update = (index, field, value) => {
      setSaved(false)
      setWindowsDirty(true)
      setWindows((current) => current.map((window, at) => (at === index ? { ...window, [field]: value } : window)))
    }

    const save = async (patch, options) => {
      setBusy(true)
      setError(null)
      try {
        const next = await writeState(patch)
        if (options?.keepDrafts === true) applyStatus(next)
        else applyAll(next)
        setSaved(true)
      } catch (reason) {
        setError(`${t('error.save')}: ${reason instanceof Error ? reason.message : String(reason)}`)
      } finally {
        setBusy(false)
      }
    }

    /** Discard unsaved edits: back to what the Host currently has. */
    const cancelEdits = () => {
      setSaved(false)
      if (snapshot === null) reload()
      else applyAll(snapshot)
    }

    /** Fill the form with the built-in defaults; nothing is saved yet. */
    const restoreDefaults = () => {
      setSaved(false)
      setWindowsDirty(true)
      setArmed(true)
      setIdleMinutes(30)
      setWarningSeconds(60)
      setCloseLeadSeconds(3)
      setKeepAwakeInWindow(true)
      setWaitingForUserCountsAsIdle(false)
      setIgnoreWindows(false)
      setWindows([{ start: '23:00', end: '07:00', repeat: 'daily', persistent: true }])
    }


    /**
     * A locale string with a built-in fallback.
     *
     * The client bundle that registers the locale strings may be older than this
     * page (it is rebuilt by the harness), so a missing key must show readable
     * text instead of the key name.
     */
    const label = (key, fallback) => {
      const value = typeof t === 'function' ? t(key) : key
      return typeof value === 'string' && value !== '' && value !== key ? value : fallback
    }

    const statusLines = []
    if (snapshot !== null && snapshot.monitoring === false) {
      statusLines.push(`${t('switch.off')} · ${t('status.notMonitoring')}`)
    } else if (snapshot !== null) {
      statusLines.push(
        `${snapshot.armed ? t('switch.on') : t('switch.off')} · ` +
          `${snapshot.active ? t('status.busy') : t('status.idle')} · ` +
          `${snapshot.config?.ignoreWindows === true ? t('status.ignoreWindows') : snapshot.inWindow ? t('status.window.yes') : t('status.window.no')}`,
      )
      if (!snapshot.inWindow && typeof snapshot.opensInMinutes === 'number') {
        statusLines.push(t('status.next').replace('{minutes}', String(snapshot.opensInMinutes)))
      }
      if (snapshot.windowsStale) statusLines.push(t('status.staleHint'))
      if (snapshot.pending) {
        statusLines.push(
          t('status.pending').replace('{seconds}', String(snapshot.pending.remainingSeconds)).replace('{action}', actionLabel(t, snapshot.pending.action)),
        )
      }
      statusLines.push(`${t('status.idle')}: ${snapshot.idleSeconds}s`)
    }

    const windowNote = (window) => {
      const notes = []
      const repeat = repeatOf(window)
      if (repeat === 'once') {
        const end = occurrenceEnd(window, window.date)
        if (end !== null) {
          const from = `${window.date} ${window.start}`
          const to = `${localDateKey(end)} ${pad2(end.getHours())}:${pad2(end.getMinutes())}`
          notes.push(t('windows.note.once').replace('{from}', from).replace('{to}', to))
        }
      }
      if (repeat === 'count') notes.push(t('windows.note.count').replace('{remaining}', String(window.remaining ?? 0)))
      if (repeat === 'once' && window.used) notes.push(t('windows.note.used'))
      if (window.enabled === false) notes.push(t('windows.note.disabled'))
      if (window.skipUntil) notes.push(t('windows.note.skipped').replace('{until}', new Date(window.skipUntil).toLocaleString()))
      notes.push(window.persistent ? t('windows.note.persistent') : t('windows.note.temporary'))
      return notes.join(' · ')
    }

    /**
     * Apply one draft edit, re-arming the row when it was inert.
     *
     * Editing an inert persistent row through any of its own controls is how it
     * comes back: there is no separate "re-activate" control to keep in sync.
     */
    const editWindow = (index, patch) => {
      setSaved(false)
      setWindowsDirty(true)
      setWindows((current) =>
        current.map((entry, at) => {
          if (at !== index) return entry
          const repeat = patch.repeat === 'today' ? 'once' : (patch.repeat ?? entry.repeat)
          if (entry.persistent === true && windowInert(entry)) return rearm(entry, repeat, patch)
          const next = { ...entry, ...patch }
          if (patch.repeat !== undefined) {
            // A repeat-type change starts a new lifecycle. Anchor a fresh
            // one-shot to the next/current occurrence; never reuse a stale date
            // belonging to another repeat type.
            if (repeat === 'once' && repeatOf(entry) !== 'once') {
              next.date = nextOccurrenceKey({ ...entry, ...patch }, new Date())
              next.used = false
            }
            if (repeat === 'count' && next.remaining === undefined) next.remaining = 1
            if (repeat === 'once' || repeat === 'daily') delete next.remaining
            if (repeat !== 'once') {
              delete next.date
              delete next.used
            }
          }
          return next
        }),
      )
    }

    return h(
      'div',
      { className: 'isw-page', ref: pageRef },
      styleElement,
      h('h2', { className: 'isw-title' }, t('title')),
      h(
        'div',
        { className: 'isw-row' },
        h('span', { className: 'isw-label' }, t('switch.label')),
        h(
          'button',
          {
            type: 'button',
            role: 'switch',
            'aria-checked': armed,
            'aria-label': t('switch.label'),
            className: 'isw-switch',
            disabled: busy,
            onClick: () => {
              setSaved(false)
              const next = !armed
              setArmed(next)
              save({ armed: next }, { keepDrafts: true })
            },
          },
          h('span', { className: 'isw-knob' }),
        ),
      ),
      h('p', { className: 'isw-hint' }, statusLines.join('\n')),
      h(
        'div',
        { className: 'isw-row' },
        h('span', { className: 'isw-label' }, label('timing.ignoreWindows', '立即生效（忽略时间段）')),
        h(
          'button',
          {
            type: 'button',
            role: 'switch',
            'aria-checked': ignoreWindows,
            'aria-label': label('timing.ignoreWindows', '立即生效（忽略时间段）'),
            className: 'isw-switch',
            disabled: busy,
            onClick: () => {
              setSaved(false)
              const next = !ignoreWindows
              setIgnoreWindows(next)
              if (next) setArmed(true)
              save(next ? { ignoreWindows: true, armed: true } : { ignoreWindows: false }, { keepDrafts: true })
            },
          },
          h('span', { className: 'isw-knob' }),
        ),
      ),
      h(
        'p',
        { className: 'isw-hint' },
        label(
          'timing.ignoreWindowsHint',
          '打开后忽略所有已配置的时间段：当前任何时间只要对话空闲达到阈值就进入倒计时。触发一次后会同时关闭此模式和总开关；打开它会同时打开总开关，关闭总开关也会结束此模式。',
        ),
      ),
      h('p', { className: 'isw-title' }, t('timing.title')),
      h(
        'div',
        { className: 'isw-row' },
        h('span', { className: 'isw-label' }, t('timing.idle')),
        h('input', {
          type: 'number',
          min: 0.05,
          max: 180,
          step: 1,
          className: 'isw-input isw-count',
          value: idleMinutes,
          'aria-label': t('timing.idle'),
          onChange: (event) => {
            setSaved(false)
            setIdleMinutes(event.target.value === '' ? '' : Number(event.target.value))
          },
        }),
      ),
      h(
        'div',
        { className: 'isw-row' },
        h('span', { className: 'isw-label' }, t('timing.warning')),
        h('input', {
          type: 'number',
          min: 0,
          max: 1800,
          step: 1,
          className: 'isw-input isw-count',
          value: warningSeconds,
          'aria-label': t('timing.warning'),
          onChange: (event) => {
            setSaved(false)
            setWarningSeconds(event.target.value === '' ? '' : Number(event.target.value))
          },
        }),
      ),
      h(
        'div',
        { className: 'isw-row' },
        h('span', { className: 'isw-label' }, label('timing.grace', '最后几秒交给系统（不可撤销）')),
        h('input', {
          type: 'number',
          min: 3,
          max: 60,
          step: 1,
          className: 'isw-input isw-count',
          value: closeLeadSeconds,
          'aria-label': t('timing.grace'),
          onChange: (event) => {
            setSaved(false)
            setCloseLeadSeconds(event.target.value === '' ? '' : Number(event.target.value))
          },
        }),
      ),
      h(
        'div',
        { className: 'isw-row' },
        h('span', { className: 'isw-label' }, label('timing.keepAwake', '等待触发时阻止系统自动休眠')),
        h(
          'button',
          {
            type: 'button',
            role: 'switch',
            'aria-checked': keepAwakeInWindow,
            'aria-label': t('timing.keepAwake'),
            className: 'isw-switch',
            disabled: busy,
            onClick: () => {
              setSaved(false)
              const next = !keepAwakeInWindow
              setKeepAwakeInWindow(next)
              save({ keepAwakeInWindow: next }, { keepDrafts: true })
            },
          },
          h('span', { className: 'isw-knob' }),
        ),
      ),
      h(
        'p',
        { className: 'isw-hint' },
        label(
          'timing.keepAwakeHint',
          '开启后，在有效时间段内保持系统不因空闲而睡眠（不点亮屏幕）。合盖或手动睡眠仍可能让系统休眠；当前仅在 Windows 生效。',
        ),
      ),
      h(
        'div',
        { className: 'isw-row' },
        h('span', { className: 'isw-label' }, label('timing.waitingAsIdle', '等待用户回答/批准时也视作空闲')),
        h(
          'button',
          {
            type: 'button',
            role: 'switch',
            'aria-checked': waitingForUserCountsAsIdle,
            'aria-label': label('timing.waitingAsIdle', '等待用户回答/批准时也视作空闲'),
            className: 'isw-switch',
            disabled: busy,
            onClick: () => {
              setSaved(false)
              const next = !waitingForUserCountsAsIdle
              setWaitingForUserCountsAsIdle(next)
              save({ waitingForUserCountsAsIdle: next }, { keepDrafts: true })
            },
          },
          h('span', { className: 'isw-knob' }),
        ),
      ),
      h(
        'p',
        { className: 'isw-hint' },
        label(
          'timing.waitingAsIdleHint',
          '开启后，会话在提问、等待计划确认或等待权限批准时不再阻止关机；空闲计时仍从最后一次会话活动开始。后台任务、终端活动和排队输入仍视为忙碌。',
        ),
      ),
      h('p', { className: 'isw-hint' }, `${t('timing.idleHint')}\n${t('timing.warningHint')}\n${label('timing.graceHint', '倒计时最后 N 秒交给系统关机命令，这几秒无法撤销，用来保证 DSH 关闭后关机仍然发生；默认 3 秒。')}`),
      h('p', { className: 'isw-title' }, t('windows.title')),
      h(
        'div',
        { className: 'isw-windows' },
        windows.length === 0 ? h('p', { className: 'isw-hint' }, t('windows.empty')) : null,
        windows.map((window, index) =>
          h(
            'div',
            { className: 'isw-window', key: `w-${index}`, 'data-inert': windowInert(window) ? 'true' : 'false' },
            h('input', {
              type: 'time',
              className: 'isw-input',
              value: window.start,
              'aria-label': t('windows.start'),
              onChange: (event) => update(index, 'start', event.target.value),
            }),
            h('span', { className: 'isw-hint' }, '→'),
            h('input', {
              type: 'time',
              className: 'isw-input',
              value: window.end,
              'aria-label': t('windows.end'),
              onChange: (event) => update(index, 'end', event.target.value),
            }),
            h(
              'select',
              {
                className: 'isw-select',
                // An inert persistent row shows a placeholder instead of its old
                // repeat type: re-picking one is exactly how it is re-activated,
                // and a native select only fires when the value really changes.
                value: windowStale(window) ? '' : window.repeat,
                title: windowStale(window)
                  ? label('windows.reactivatePick', '已失效：重新选择重复方式即可重新激活')
                  : undefined,
                'aria-label': t('windows.repeat'),
                onChange: (event) => {
                  const repeat = event.target.value
                  if (repeat === '') return
                  // "Every day" can only be persistent; the others keep what the
                  // user picked.
                  editWindow(index, repeat === 'daily' ? { repeat, persistent: true } : { repeat })
                },
              },
              windowStale(window)
                ? h('option', { value: '' }, label('windows.note.inert', '已失效，重新选择即激活'))
                : null,
              h('option', { value: 'daily' }, t('windows.repeat.daily')),
              h('option', { value: 'once' }, t('windows.repeat.once')),
              h('option', { value: 'count' }, t('windows.repeat.count')),
            ),
            window.repeat === 'count'
              ? h('input', {
                  type: 'number',
                  min: 1,
                  className: 'isw-input isw-count',
                  value: window.remaining ?? 1,
                  'aria-label': t('windows.count'),
                  // A new number is also a re-activation for a used-up row.
                  onChange: (event) => editWindow(index, { remaining: Math.max(1, Number(event.target.value) || 1) }),
                })
              : null,
            h(
              'select',
              {
                className: 'isw-select',
                value: window.repeat === 'daily' ? 'persistent' : window.persistent ? 'persistent' : 'temporary',
                // A daily window is always persistent, so the choice is not
                // offered there; switch the repeat type to get it back.
                disabled: busy || window.repeat === 'daily',
                title: window.repeat === 'daily' ? t('windows.persist.dailyForced') : undefined,
                'aria-label': t('windows.persist.persistent'),
                onChange: (event) => update(index, 'persistent', event.target.value === 'persistent'),
              },
              h('option', { value: 'persistent' }, t('windows.persist.persistent')),
              h('option', { value: 'temporary' }, t('windows.persist.temporary')),
            ),
            h(
              'label',
              { className: 'isw-check' },
              h('input', {
                type: 'checkbox',
                checked: window.enabled !== false,
                'aria-label': t('windows.enabled'),
                onChange: (event) => update(index, 'enabled', event.target.checked),
              }),
              h('span', null, t('windows.enabled')),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'isw-button',
                disabled: busy,
                onClick: () => {
                  setSaved(false)
                  setWindowsDirty(true)
                  setWindows((current) => current.filter((_window, at) => at !== index))
                },
              },
              t('windows.remove'),
            ),
            h('span', { className: 'isw-note' }, windowNote(window)),
          ),
        ),
        h(
          'div',
          { className: 'isw-window' },
          h(
            'button',
            {
              type: 'button',
              className: 'isw-button',
              disabled: busy,
              onClick: () => {
                setSaved(false)
                setWindowsDirty(true)
                setWindows((current) => [...current, { start: '23:00', end: '07:00', repeat: 'daily', persistent: true, enabled: true }])
              },
            },
            t('windows.add'),
          ),
        ),
      ),
      h('p', { className: 'isw-hint' }, t('windows.hint')),
      saved ? h('p', { className: 'isw-saved isw-message' }, t('saved')) : null,
      error === null
        ? null
        : h(
            'p',
            { className: 'isw-error isw-message' },
            error,
            ' ',
            h('button', { type: 'button', className: 'isw-button', disabled: busy, onClick: reload }, t('action.retry')),
          ),
      // The action bar is pinned to the panel's bottom, outside the flow.
      h(
        ActionBar,
        { key: 'bar' },
        h('button', { type: 'button', className: 'isw-button', disabled: busy, onClick: restoreDefaults }, t('action.restoreDefaults')),
        h('span', { className: 'isw-footer-spacer' }),
        h('button', { type: 'button', className: 'isw-button', disabled: busy, onClick: cancelEdits }, t('action.cancel')),
        h(
          'button',
          {
            type: 'button',
            className: 'isw-button',
            'data-primary': 'true',
            disabled:
              busy ||
              windows.some((window) => window.start === '' || window.end === '') ||
              !(Number(idleMinutes) >= 0.05) ||
              Number(idleMinutes) > 180 ||
              !Number.isFinite(Number(warningSeconds)) ||
              Number(warningSeconds) < 0 ||
              Number(warningSeconds) > 1800 ||
              !Number.isFinite(Number(closeLeadSeconds)) ||
              !(Number(closeLeadSeconds) >= 3) ||
              Number(closeLeadSeconds) > 60,
            onClick: () => {
              const patch = {
                idleMinutes: Number(idleMinutes),
                warningSeconds: Number(warningSeconds),
                closeLeadSeconds: Math.floor(Number(closeLeadSeconds)),
                armed,
                keepAwakeInWindow,
                waitingForUserCountsAsIdle,
                ignoreWindows,
              }
              // Send the window list only after a local edit. Otherwise a
              // mounted Settings page would overwrite enabled flags changed by
              // the title-bar picker with its older draft.
              if (windowsDirty) patch.windows = windows
              save(patch)
            },
          },
          t('action.save'),
        ),
      ),
    )
    }

    /** A small clock glyph for the settings navigation cell. */
  return SettingsPage
}


    /**
     * Settings section entry point: a thin shell that pulls the page chunk.
     *
     * Keeping the heavy page out of the startup bundle means the title-bar
     * switch and the stream start before it is parsed; a load failure degrades
     * to a short message instead of an empty section.
     */
    /**
     * Settings section entry point.
     *
     * The page is built once per mount from the same React instance and stream
     * helpers the rest of the client uses; there is no second network request,
     * which is what a dsh-app:// dynamic import would need and cannot make.
     */
    function SettingsSection({ t }) {
      const Page = React.useMemo(
        () => createSettingsPage({ React, h, subscribeState, readState, writeState, actionLabel }),
        [],
      )
      return h(Page, { t })
    }

    function NavGlyph() {
      return h(
        'svg',
        { width: 18, height: 18, viewBox: '0 0 18 18', 'aria-hidden': true, focusable: false },
        h('circle', { cx: 9, cy: 9, r: 6.6, fill: 'none', stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', {
          d: 'M9 5.4V9l2.6 1.7',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'idle-shutdown: dictionaries')
        const t = ctx.locale.bind(NS)

        const isDesktop = typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)
        if (isDesktop) {
          ctx.effect(() =>
            ctx.slots.inject('shell.overlay', () =>
              ctx.slots.register({ name: 'shell.overlay', id: 'idle-shutdown.switch', order: 10 }, () => h(TitleBarButton, { t })),
            ),
          )
        }

        ctx.effect(() =>
          ctx.slots.inject('settings.section', () =>
            ctx.slots.register(
              { name: 'settings.section', id: NS, order: 6, label: () => t('nav'), locale: NS },
              () => h(SettingsSection, { t }),
            ),
          ),
        )

        ctx.effect(() =>
          ctx.slots.inject('settings.section.icon', () =>
            ctx.slots.register({ name: 'settings.section.icon', id: NS, order: 6, locale: NS }, NavGlyph),
          ),
        )
      },
    }
  },
})
