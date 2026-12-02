import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { stripTerminalSequences, visibleWidth, type Terminal } from '@earendil-works/pi-tui'
import { loadAnnotator, ROOT } from '../src/annotator'
import { readConfig } from '../src/config'
import { runSession } from '../src/runner'
import { Dashboard, LiveTui, ParallelDashboard } from '../src/tui'
import type { RunProgress } from '../src/progress'

const runtime = await loadAnnotator(), config = await readConfig()
const dir = path.join(ROOT, 'results/tests', 'tui-' + randomUUID())
let snapshots: RunProgress[] = []

test('operator updates follow real Pi requests, guesses, checkpoint changes, usage, and completion', async () => {
  const r = await runSession({ runtime, config, model: config.models[0], participant: 1, trials: 2,
    dryRun: true, quiet: true, directory: path.join(dir, 'events'), onProgress: p => snapshots.push(p) })
  assert.equal(r.checkpoint.status, 'complete')
  assert.equal(snapshots[0].kind, 'started')
  assert.equal(snapshots.at(-1)!.status, 'complete')
  assert.equal(snapshots.filter(p => p.kind === 'request').length, 22)
  assert.ok(snapshots.some(p => p.kind === 'stream' && p.tool?.name === 'submit_guess'))
  const guess = snapshots.find(p => p.kind === 'tool-end' && p.tool?.name === 'submit_guess')!
  assert.deepEqual(guess.lastGuess, { answer: 'example', trial: 1, percent: 30, correct: false })
  const judgments = snapshots.filter(p => p.kind === 'tool-end' && p.tool?.name === 'judge_source')
  assert.deepEqual(judgments.map(p => p.lastSource), r.checkpoint.state.records.map(rec => ({
    source: rec.judgedSource, trial: rec.index + 1, correct: rec.judgedCorrect,
  })))
  const dashboard = new Dashboard({ rows: 24 })
  for (const p of snapshots) dashboard.update(p)
  assert.ok(dashboard.entries.some(e => e.message.includes('T1 30%  Word: Incorrect'.replace('  ', ' '))))
  assert.ok(dashboard.frame(100, 24, false).some(line => line.includes('Last source:') && line.includes('(T2)')))
  assert.ok(snapshots.some(p => p.observation.phase === 'judge' && p.observation.percent === 100))
  const final = snapshots.at(-1)!
  assert.equal(final.completed, 2); assert.equal(final.totalTokens, r.checkpoint.totalTokens)
  assert.equal(final.inputTokens + final.outputTokens, final.totalTokens)
  assert.equal(final.costUsd, 0); assert.equal(final.costKind, 'mock'); assert.equal(final.toolCalls, 22)
  for (const p of snapshots) {
    const text = JSON.stringify(p)
    assert.ok(!text.includes('drawingId')); assert.ok(!text.includes('judgedSource')); assert.ok(!text.includes('offline-mock-key'))
  }
})

test('dashboard fits narrow, standard, wide, and resized terminals with all requested metrics', () => {
  const d = new Dashboard({ rows: 24 })
  d.queueIndex = 2; d.queueTotal = 4
  for (const p of snapshots) d.update(p)
  const guess = snapshots.find(p => p.kind === 'tool-end' && p.tool?.name === 'submit_guess')!
  d.update(guess)
  for (const [width, height] of [[40, 12], [60, 18], [80, 24], [120, 36], [25, 10], [1, 1]]) {
    const frame = d.frame(width, height)
    assert.ok(frame.length <= height)
    for (const line of frame) assert.ok(visibleWidth(line) <= width, `overflow ${width}: ${stripTerminalSequences(line)}`)
    if (width >= 40 && height >= 12) {
      const text = stripTerminalSequences(frame.join('\n'))
      for (const label of ['qwen/qwen3.8-27b', 'Checkpoint', 'Last guess:', 'example', 'Tool:', 'Tokens', 'Cost']) assert.ok(text.includes(label), label)
    }
  }
  const live = stripTerminalSequences(d.frame(100, 24).join('\n'))
  d.scroll(10)
  const history = stripTerminalSequences(d.frame(100, 24).join('\n'))
  assert.notEqual(live, history); assert.ok(history.includes('newer entries'))
  // Reaching the oldest entry must not create invisible extra scroll steps.
  d.scroll(10000)
  const oldest = d.frame(100, 28, false).join('\n')
  const offset = d.scrollOffset
  d.scroll(-1)
  assert.equal(d.scrollOffset, offset - 1)
  assert.notEqual(oldest, d.frame(100, 28, false).join('\n'))
  // A taller viewport clamps the stored offset, too, so reversing still moves.
  d.scroll(10000); d.frame(100, 40)
  const resizedOffset = d.scrollOffset
  d.scroll(-1); assert.equal(d.scrollOffset, resizedOffset - 1)
})

test('terminal control sequences from guesses and errors cannot execute in the dashboard', () => {
  const p = { ...snapshots.at(-1)!, status: 'error' as const, error: '\x1b[2Jbad\x1b]0;owned\x07\nmessage',
    lastGuess: { answer: '\x1b[31mexample\r\nhello', trial: 1, percent: 30 } }
  const d = new Dashboard({ rows: 24 }); d.update(p)
  const frame = d.frame(100, 24, false).join('\n')
  assert.ok(!frame.includes('\x1b')); assert.ok(!frame.includes('\x07'))
  assert.ok(frame.includes('example hello')); assert.ok(frame.includes('Resume with:'))
})

test('abort saves an interrupted checkpoint and resume keeps accounting and the current image', async () => {
  const controller = new AbortController()
  const first: RunProgress[] = []
  const r = await runSession({ runtime, config, model: config.models[0], participant: 1, trials: 1,
    dryRun: true, quiet: true, directory: path.join(dir, 'abort'), mockDelayMs: 50, signal: controller.signal,
    onProgress: p => { first.push(p); if (p.kind === 'request' && p.requests === 3) setTimeout(() => controller.abort(), 10) } })
  assert.equal(r.checkpoint.status, 'interrupted')
  assert.equal(r.checkpoint.state.current!.step, 3)
  assert.equal(first.at(-1)!.status, 'interrupted')
  assert.equal(r.checkpoint.requests, 3)
  const resumed: RunProgress[] = []
  const next = await runSession({ runtime, config, model: config.models[0], participant: 1, trials: 1,
    dryRun: true, quiet: true, directory: r.directory, resume: r.checkpoint, onProgress: p => resumed.push(p) })
  assert.equal(next.checkpoint.status, 'complete')
  assert.equal(resumed[0].totalTokens, r.checkpoint.totalTokens)
  assert.equal(resumed[0].observation.percent, 30)
  assert.equal(next.checkpoint.state.records.length, 1)
  assert.equal(next.checkpoint.requests, 12)
})

test('an observer exception cannot change the experiment or tool results', async () => {
  const r = await runSession({ runtime, config, model: config.models[0], participant: 1, trials: 1,
    dryRun: true, quiet: true, directory: path.join(dir, 'observer'), onProgress: () => { throw new Error('broken display') } })
  assert.equal(r.checkpoint.status, 'complete')
  assert.equal(r.checkpoint.requests, 11)
  const audit = readFileSync(path.join(r.directory, 'events.jsonl'), 'utf8')
  assert.ok(!audit.includes('broken display'))
})

class TestTerminal implements Terminal {
  rows = 24; columns = 80; kittyProtocolActive = false; raw = false
  writes = ''; input?: (data: string) => void; resize?: () => void
  start(input: (data: string) => void, resize: () => void) { this.input = input; this.resize = resize; this.raw = true }
  stop() { this.raw = false }
  async drainInput() {}
  write(s: string) { this.writes += s }
  moveBy() {} hideCursor() {} showCursor() {} clearLine() {} clearFromCursor() {} clearScreen() {} setTitle() {} setProgress() {} setProgramStatus() {}
}
test('Pi TUI handles scrolling, resize, Q, and terminal restoration', async () => {
  const terminal = new TestTerminal()
  let stops = 0
  const ui = new LiveTui(() => { stops++ }, terminal)
  ui.start()
  for (const p of snapshots) ui.update(p)
  await new Promise(r => setTimeout(r, 30))
  assert.ok(terminal.writes.includes('AI GUESS'))
  terminal.input?.('\x1b[A')
  assert.equal(ui.dashboard.scrollOffset, 1)
  terminal.input?.('\x1b[5~')
  assert.equal(ui.dashboard.scrollOffset, 9)
  terminal.input?.('\x1b[6~')
  assert.equal(ui.dashboard.scrollOffset, 1)
  terminal.input?.('\x1b[F')
  assert.equal(ui.dashboard.scrollOffset, 0)
  terminal.columns = 40; terminal.rows = 12; terminal.resize?.()
  await new Promise(r => setTimeout(r, 30))
  terminal.input?.('q'); terminal.input?.('\x03')
  assert.equal(stops, 1)
  ui.stop(); ui.stop()
  assert.equal(terminal.raw, false)
  assert.ok(terminal.writes.includes('\x1b[?1049l'))
})

test('piped CLI uses plain output and explicit --tui explains the terminal requirement', () => {
  const launch = (...args: string[]) => spawnSync(process.execPath,
    [path.join(ROOT, 'node_modules/tsx/dist/cli.mjs'), path.join(ROOT, 'src/cli.ts'), ...args],
    { cwd: ROOT, encoding: 'utf8', timeout: 20000 })
  const plain = launch('--dry-run', '--trials', '1')
  assert.equal(plain.status, 0, plain.stderr)
  assert.ok(plain.stdout.includes('complete:'))
  assert.ok(!plain.stdout.includes('\x1b'))
  const forced = launch('--tui', '--dry-run', '--trials', '1')
  assert.equal(forced.status, 1)
  assert.ok(forced.stderr.includes('interactive terminal'))
})

test('parallel TUI keyboard switches details without stealing focus on worker updates', async () => {
  const terminal = new TestTerminal()
  const ui = new LiveTui(() => {}, terminal, { parallel: true })
  ui.setPool({ total: 4, concurrency: 4, active: 4, settled: 0, pending: 0 })
  ui.start()
  try {
    for (let index = 0; index < 4; index++) for (const p of snapshots)
      ui.updateSession({ ...p, participant: index + 1 }, index)
    await new Promise(r => setTimeout(r, 30))
    const dashboard = ui.dashboard as ParallelDashboard
    terminal.input?.('\x1b[C'); assert.equal(dashboard.selected, 1)
    terminal.input?.('\t'); assert.equal(dashboard.selected, 2)
    ui.updateSession(snapshots.at(-1)!, 3); assert.equal(dashboard.selected, 2)
    terminal.input?.('\x1b[D'); assert.equal(dashboard.selected, 1)
    terminal.input?.('\x1b[A'); assert.equal(dashboard.scrollOffset, 1)
    terminal.input?.('\x1b[F'); assert.equal(dashboard.scrollOffset, 0)
  } finally { ui.stop() }
  assert.equal(terminal.raw, false)
})
