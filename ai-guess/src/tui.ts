import { ProcessTerminal, TuiAltScreen, matchesKey, stripTerminalSequences, truncateToWidth, sliceByColumn, visibleWidth, wrapTextWithAnsi,
  type Component, type Terminal } from '@earendil-works/pi-tui'
import type { RunProgress } from './progress'
import type { PoolState } from './pool'

const RESET = '\x1b[0m'
const style = { strong: '\x1b[1m', accent: '\x1b[36m', muted: '\x1b[90m', warning: '\x1b[33m', error: '\x1b[31m', success: '\x1b[32m' }
export const clean = (s: string) => stripTerminalSequences(s).replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').replace(/\s+/g, ' ').trim()
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const number = (n: number) => n.toLocaleString('en-US')
const usd = (n: number) => '$' + n.toFixed(6)
const duration = (ms: number) => {
  const sec = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(sec / 60).toString().padStart(2, '0')}:${(sec % 60).toString().padStart(2, '0')}`
}
function toolText(p: RunProgress) {
  if (!p.tool) return 'Waiting for a tool call'
  const argument = p.tool.observedId ? 'id: ' + p.tool.observedId :
    p.tool.answer !== undefined ? JSON.stringify(clean(p.tool.answer)) : p.tool.source ?? ''
  return clean(`${p.tool.name}(${argument})${p.tool.isError ? ' [rejected]' : ''}`)
}
export interface ActivityLine { time: number; message: string; error: boolean }
function verdict(correct: boolean) { return correct ? 'Correct' : 'Incorrect' }

export class Dashboard implements Component {
  capturesViewportInput = true
  current?: RunProgress
  entries: ActivityLine[] = []
  queueIndex = 1
  queueTotal = 1
  startedAt = Date.now()
  requestAt?: number
  scrollOffset = 0
  stopping = false
  private historyRows = 1
  constructor(readonly terminal: Pick<Terminal, 'rows'>) {}
  invalidate() {}
  update(p: RunProgress) {
    this.current = p
    if (p.kind === 'started') { this.startedAt = p.at; this.requestAt = undefined; this.stopping = false }
    if (p.kind === 'request') this.requestAt = p.at
    if (p.kind === 'usage' || p.kind === 'finished') this.requestAt = undefined
    if (p.kind === 'started' || p.kind === 'tool-start' || p.kind === 'tool-end' || p.kind === 'finished') {
      const error = p.status === 'interrupted' ? undefined : p.error
      const where = p.observation.phase === 'finished' ? 'finished' : `T${p.observation.trial} ${p.observation.percent}%`
      const guess = p.lastGuess, source = p.lastSource
      const scored = p.kind === 'tool-end' && !p.tool?.isError && (
        p.tool?.name === 'submit_guess' && guess?.correct !== undefined ? `T${guess.trial} ${guess.percent}%  Word: ${verdict(guess.correct)}  ${JSON.stringify(clean(guess.answer))}` :
        p.tool?.name === 'judge_source' && source ? `T${source.trial}  Source: ${verdict(source.correct)}  ${source.source}` : undefined)
      const message = scored || (p.kind === 'started' ? `${p.activity}: ${p.model}, participant ${p.participant}` :
        p.kind === 'tool-start' ? `${where}  ${toolText(p)}` :
        p.kind === 'tool-end' ? `${where}  ${error ? 'Rejected: ' + error : p.observation.phase === 'judge' ? 'Full drawing: judge the source' : 'Observation ready'}` : p.activity + (error ? ': ' + error : ''))
      this.entries.push({ time: p.at, message: clean(message), error: !!error })
      if (this.scrollOffset) this.scrollOffset++
      if (this.entries.length > 300) this.entries.shift()
      this.scrollOffset = Math.min(this.scrollOffset, Math.max(0, this.entries.length - this.historyRows))
    }
  }
  scroll(delta: number) {
    if (!this.historyRows) return
    this.scrollOffset = Math.max(0, Math.min(Math.max(0, this.entries.length - this.historyRows), this.scrollOffset + delta))
  }
  follow() { this.scrollOffset = 0 }
  render(width: number): string[] { return this.frame(width, this.terminal.rows, true) }
  frame(width: number, rows: number, color = true, now = Date.now()): string[] {
    width = Math.max(1, width); rows = Math.max(1, rows)
    const paint = (s: string, role: keyof typeof style) => color ? style[role] + s + RESET : s
    const fit = (s: string) => truncateToWidth(s, width, width > 3 ? '...' : '')
    const p = this.current
    if (!p) return [fit(paint('AI GUESS  Starting...', 'strong'))]
    const compact = rows < 20
    const ended = p.status !== 'running'
    const error = p.status === 'interrupted' ? undefined : p.error
    const phase = p.observation.phase === 'judge' ? 'Judge source' : p.observation.phase === 'finished' ? 'Finished' : 'Guess word'
    const percent = p.observation.percent
    const barWidth = width < 55 ? 10 : 20
    const ink = Math.round((percent ?? (p.status === 'complete' ? 100 : 0)) / 100 * barWidth)
    const bar = '[' + '#'.repeat(ink) + '-'.repeat(barWidth - ink) + ']'
    const status = this.stopping && !ended ? 'Stopping; saving checkpoint...' : p.activity
    const mode = p.dryRun ? 'DRY RUN / NO API' : 'LIVE'
    const badge = (correct: boolean) => paint(verdict(correct), correct ? 'success' : 'error')
    const guess = p.lastGuess ? `${p.lastGuess.correct === undefined ? '' : badge(p.lastGuess.correct) + ' '}${JSON.stringify(clean(p.lastGuess.answer))}  (T${p.lastGuess.trial}, ${p.lastGuess.percent}%)` : 'No guess yet'
    const source = p.lastSource ? `Last source: ${badge(p.lastSource.correct)} ${p.lastSource.source} (T${p.lastSource.trial})` : 'Last source: No judgment yet'
    const costKind = p.costKind === 'mock' ? 'mock; no charge' : p.costKind === 'reported' ? 'provider reported' : p.costKind === 'mixed' ? 'reported + estimated' : 'estimated'
    const header = [
      paint(`AI GUESS   ${mode}   Session ${this.queueIndex}/${this.queueTotal}`, 'strong'),
      paint(clean(p.model), 'accent'),
      `Participant ${p.participant}   Trial ${p.observation.trial}/${p.trials}   Done ${p.completed}/${p.trials}`,
      `Checkpoint ${bar} ${percent === undefined ? '--' : percent + '%'}   ${phase}`,
      paint(`${p.status === 'running' && !this.stopping ? ['|', '/', '-', '\\'][Math.floor(now / 250) % 4] + ' ' : ''}${status}`, p.status === 'error' ? 'error' : p.status === 'complete' ? 'success' : 'warning'),
      `Last guess: ${guess}`,
      `Tool: ${toolText(p)}`,
      `Tokens ${number(p.totalTokens)}   In ${number(p.inputTokens)}   Out ${number(p.outputTokens)}`,
      `Cost ${usd(p.costUsd)} / $${p.maxCostUsd.toFixed(2)}  (${costKind})`,
      `Requests ${p.requests}/${p.maxRequests}   Tool calls ${p.toolCalls}   Elapsed ${duration(now - this.startedAt)}`,
      source,
    ]
    if (!compact) header.push(this.requestAt !== undefined ? `Waiting for response: ${duration(now - this.requestAt)}   Usage updates after each response.` :
      'Usage updates per response; cache/reasoning included when reported.')
    if (error) header.push(paint('Error: ' + clean(error), 'error'))
    const path = clean(p.directory).replaceAll('\\', '/')
    const pathWidth = Math.max(1, width - 12)
    const location = visibleWidth(path) > pathWidth ? '...' + sliceByColumn(path, visibleWidth(path) - pathWidth + 3, pathWidth - 3) : path
    const footer = [
      paint((ended ? 'Saved: ' : 'Output: ') + location, 'muted'),
      paint(ended ? p.status === 'complete' ? 'Complete. Results saved by model and participant.' : 'Resume with: npm start -- --resume <output directory>' :
        'Q / Ctrl+C stop + save   Up/Down, PgUp/PgDn scroll   End follow', 'muted'),
    ]
    // Small terminals keep all six requested metrics; drop history and auxiliary rows first.
    if (rows < header.length + footer.length + 2) {
      this.historyRows = 0; this.scrollOffset = 0
      const essentials = [header[0], header[1], header[2], header[3], header[5], source, header[6], header[7], header[8], header[4]]
      if (error) essentials.push(paint('Error: ' + clean(error), 'error'))
      return [...essentials, ...footer].slice(0, rows).map(fit)
    }
    const available = rows - header.length - footer.length - 2
    this.historyRows = available
    const maxOffset = Math.max(0, this.entries.length - available)
    const offset = Math.min(this.scrollOffset, maxOffset)
    this.scrollOffset = offset
    const end = this.entries.length - offset
    const entries = this.entries.slice(Math.max(0, end - available), end)
    const history = entries.map(e => paint(`${clock.format(e.time)}  `, 'muted') + (e.error ? paint(e.message, 'error') : e.message))
    const title = 'Activity (JST)' + (offset ? `   ${offset} newer entries; End to follow` : '   following latest')
    return [...header, paint('-'.repeat(Math.min(width, 80)), 'muted'), paint(title, 'strong'),
      ...Array(Math.max(0, available - history.length)).fill(''), ...history, ...footer].slice(0, rows).map(fit)
  }
}

export interface SessionFailure { model: string; participant: number; dryRun: boolean; error: string }
export class ParallelDashboard extends Dashboard {
  readonly jobs = new Map<number, Dashboard>()
  readonly failedJobs = new Map<number, SessionFailure>()
  pool: PoolState = { total: 0, concurrency: 0, active: 0, settled: 0, pending: 0 }
  selected = 0
  updateJob(p: RunProgress, index: number) {
    let job = this.jobs.get(index)
    if (!job) { job = new Dashboard(this.terminal); this.jobs.set(index, job) }
    job.queueIndex = index + 1; job.queueTotal = this.pool.total
    job.update(p)
    if (this.jobs.size + this.failedJobs.size === 1) this.selected = index
    this.current = this.jobs.get(this.selected)?.current
  }
  failJob(index: number, failure: SessionFailure) {
    const job = this.jobs.get(index)
    if (job?.current) job.update({ ...job.current, kind: 'finished', at: Date.now(), status: 'error',
      activity: 'Session failed', error: failure.error })
    else this.failedJobs.set(index, failure)
    if (this.jobs.size + this.failedJobs.size === 1) this.selected = index
  }
  select(delta: number) {
    const keys = [...this.jobs.keys(), ...this.failedJobs.keys()].sort((a, b) => a - b)
    if (!keys.length) return
    this.selected = keys[(keys.indexOf(this.selected) + delta + keys.length) % keys.length]
    this.current = this.jobs.get(this.selected)?.current
    this.scrollOffset = this.jobs.get(this.selected)?.scrollOffset ?? 0
  }
  override scroll(delta: number) {
    const job = this.jobs.get(this.selected)
    job?.scroll(delta); this.scrollOffset = job?.scrollOffset ?? 0
  }
  override follow() { this.jobs.get(this.selected)?.follow(); this.scrollOffset = 0 }
  override frame(width: number, rows: number, color = true, now = Date.now()): string[] {
    const fit = (s: string) => truncateToWidth(s, Math.max(1, width), width > 3 ? '...' : '')
    const paint = (s: string, role: keyof typeof style) => color ? style[role] + s + RESET : s
    const jobs = [...this.jobs.entries()].sort(([a], [b]) => a - b)
    const snapshots = jobs.flatMap(([, j]) => j.current ? [j.current] : [])
    const tokens = snapshots.reduce((n, p) => n + p.totalTokens, 0)
    const cost = snapshots.reduce((n, p) => n + p.costUsd, 0)
    const failed = snapshots.filter(p => p.status === 'error').length + this.failedJobs.size
    const first = snapshots[0] ?? this.failedJobs.values().next().value
    const mode = first?.dryRun ? 'DRY RUN' : first ? 'LIVE' : 'STARTING'
    const prefix = [paint(`AI GUESS  ${mode}  Parallel ${this.pool.active}/${this.pool.concurrency}`, 'strong'),
      `Queue ${this.pool.settled}/${this.pool.total} finished  Pending ${this.pool.pending}  Errors ${failed}`]
    if (rows >= 16) prefix.push(`All sessions: Tokens ${number(tokens)}  Cost ${usd(cost)}`)
    if (rows >= 24 && (jobs.length || this.failedJobs.size)) {
      prefix.push(paint('SESSION  MODEL / PARTICIPANT   TRIAL   SHOWN   STATUS', 'muted'))
      const limit = Math.min(6, Math.max(1, rows - 20))
      const summaries = [
        ...jobs.map(([index, job]) => ({ index, model: job.current!.model, participant: job.current!.participant,
          done: String(job.current!.completed) + '/' + job.current!.trials, percent: job.current!.observation.percent,
          status: job.current!.status })),
        ...[...this.failedJobs.entries()].map(([index, f]) => ({ index, model: f.model, participant: f.participant,
          done: '--', percent: undefined, status: 'error' })),
      ].sort((a, b) => a.index - b.index)
      const visible = summaries.filter(j => j.status === 'running' || j.status === 'error').slice(0, limit)
      const selected = summaries.find(j => j.index === this.selected)!
      if (!visible.some(j => j.index === this.selected)) {
        if (visible.length >= limit) visible.pop()
        visible.unshift(selected)
      }
      for (const p of visible) {
        const model = p.model.split('/').slice(1).join('/')
        const line = `${p.index === this.selected ? '>' : ' '} ${String(p.index + 1).padStart(2)}  ${model} / P${p.participant}  ${p.done}  ${p.percent ?? '--'}%  ${p.status}`
        prefix.push(p.index === this.selected ? paint(clean(line), 'accent') : clean(line))
      }
    }
    const job = this.jobs.get(this.selected)
    const failure = this.failedJobs.get(this.selected)
    if (failure) return [...prefix, paint(`Detail ${this.selected + 1}/${this.pool.total}   Left/Right or Tab: switch session`, 'accent'),
      paint(clean(failure.model), 'accent'), `Participant ${failure.participant}`,
      paint('Session could not start.', 'error'), ...wrapTextWithAnsi('Error: ' + clean(failure.error), Math.max(1, width)),
      'Other sessions continue. Q / Ctrl+C: stop all.'].slice(0, Math.max(1, rows)).map(fit)
    if (!job) return prefix.map(fit)
    if (rows >= 16) prefix.push(paint(`Detail ${this.selected + 1}/${this.pool.total}   Left/Right or Tab: switch session`, 'accent'))
    job.stopping = this.stopping
    job.queueTotal = this.pool.total
    // Remove the detail's duplicate app title; retain its model and all six metrics.
    const detail = job.frame(width, Math.max(1, rows - prefix.length + 1), color, now).slice(1)
    this.scrollOffset = job.scrollOffset
    return [...prefix, ...detail].slice(0, Math.max(1, rows)).map(fit)
  }
}

export class LiveTui {
  readonly dashboard: Dashboard
  private tui: TuiAltScreen
  private timer?: ReturnType<typeof setInterval>
  private started = false
  constructor(readonly onStop: () => void, terminal: Terminal = new ProcessTerminal(), options: { parallel?: boolean } = {}) {
    this.dashboard = options.parallel ? new ParallelDashboard(terminal) : new Dashboard(terminal)
    this.tui = new TuiAltScreen(terminal, false, undefined, { mouse: false })
    this.tui.addChild(this.dashboard)
    this.tui.setFocus(this.dashboard)
    this.tui.addInputListener(data => {
      if (matchesKey(data, 'ctrl+c') || data === 'q' || data === 'Q') {
        if (!this.dashboard.stopping) { this.dashboard.stopping = true; this.onStop() }
      } else if (this.dashboard instanceof ParallelDashboard && (matchesKey(data, 'left') || matchesKey(data, 'right') || matchesKey(data, 'tab'))) {
        this.dashboard.select(matchesKey(data, 'left') ? -1 : 1)
      } else if (matchesKey(data, 'up') || matchesKey(data, 'pageUp')) this.dashboard.scroll(matchesKey(data, 'pageUp') ? 8 : 1)
      else if (matchesKey(data, 'down') || matchesKey(data, 'pageDown')) this.dashboard.scroll(matchesKey(data, 'pageDown') ? -8 : -1)
      else if (matchesKey(data, 'end')) this.dashboard.follow()
      else return undefined
      this.tui.requestRender()
      return { consume: true }
    })
  }
  setQueue(index: number, total: number) { this.dashboard.queueIndex = index; this.dashboard.queueTotal = total }
  setPool = (state: PoolState) => {
    if (this.dashboard instanceof ParallelDashboard) this.dashboard.pool = state
    this.tui.requestRender()
  }
  updateSession = (p: RunProgress, index: number) => {
    if (this.dashboard instanceof ParallelDashboard) this.dashboard.updateJob(p, index)
    else this.dashboard.update(p)
    this.tui.requestRender()
  }
  failSession = (index: number, failure: SessionFailure) => {
    if (this.dashboard instanceof ParallelDashboard) this.dashboard.failJob(index, failure)
    this.tui.requestRender()
  }
  start() {
    if (this.started) return
    this.started = true
    this.tui.start()
    this.timer = setInterval(() => this.tui.requestRender(), 200)
    this.timer.unref()
  }
  update = (p: RunProgress) => {
    this.dashboard.update(p)
    this.tui.requestRender()
  }
  stop() {
    if (!this.started) return
    this.started = false
    clearInterval(this.timer)
    this.tui.stop() // Restores raw mode/cursor and leaves the final dashboard in scrollback.
  }
}
