import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getMaxListeners } from 'node:events'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { runPool, type PoolState } from '../src/pool'
import { loadAnnotator, ROOT } from '../src/annotator'
import { readConfig } from '../src/config'
import { AnnotatorAdapter } from '../src/adapter'
import { mockOpenRouter } from '../src/mock'
import { runSession } from '../src/runner'
import { ParallelDashboard } from '../src/tui'
import { visibleWidth, stripTerminalSequences } from '@earendil-works/pi-tui'
import type { RunProgress } from '../src/progress'

const runtime = await loadAnnotator(), config = await readConfig()
const directory = path.join(ROOT, 'results/tests', 'parallel-' + randomUUID())
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const progress = new Map<number, RunProgress[]>()

test('pool overlaps independent tasks and never exceeds the requested concurrency', async () => {
  let active = 0, maxActive = 0
  const states: PoolState[] = []
  const outcomes = await runPool(Array.from({ length: 8 }, (_, i) => i), 3, async value => {
    active++; maxActive = Math.max(maxActive, active)
    await wait(10)
    active--; return value * 2
  }, { onState: p => states.push(p) })
  assert.equal(maxActive, 3)
  assert.deepEqual(outcomes.map(r => r.status === 'fulfilled' ? r.value : null), [0, 2, 4, 6, 8, 10, 12, 14])
  assert.equal(states.at(-1)!.active, 0); assert.equal(states.at(-1)!.settled, 8)
  assert.equal(states.at(-1)!.pending, 0)
  assert.ok(states.every(s => s.active <= 3))
})

test('one task failure does not cancel unrelated sessions', async () => {
  const result = await runPool([0, 1, 2], 2, async n => { if (n === 1) throw new Error('one failure'); return n })
  assert.deepEqual(result.map(r => r.status), ['fulfilled', 'rejected', 'fulfilled'])
})

test('abort waits for active tasks, skips queued work, and restores signal listener limits', async () => {
  const stop = new AbortController()
  const originalLimit = getMaxListeners(stop.signal)
  const started: number[] = []
  const results = await runPool(Array.from({ length: 20 }, (_, i) => i), 12, async (n, _i, signal) => {
    started.push(n)
    if (n === 11) stop.abort()
    await wait(10)
    assert.equal(signal.aborted, true)
    return n
  }, { signal: stop.signal })
  assert.equal(started.length, 12)
  assert.equal(results.filter(r => r.status === 'skipped').length, 8)
  assert.equal(getMaxListeners(stop.signal), originalLimit)
  const none = await runPool([1], 2, async () => assert.fail('must not start'), { signal: stop.signal })
  assert.equal(none[0].status, 'skipped')
})

test('same participant sessions and a resumed state have isolated Annotator storage', () => {
  const a = new AnnotatorAdapter(runtime, 1), b = new AnnotatorAdapter(runtime, 1)
  a.act('submit_guess', { observation_id: a.observationId, answer: 'first-model-only' })
  assert.equal(a.observation().percent, 20); assert.equal(b.observation().percent, 10)
  const resume = new AnnotatorAdapter(runtime, 1, 60, a.snapshot())
  b.act('submit_guess', { observation_id: b.observationId, answer: 'second-model-only' })
  a.act('show_more', { observation_id: a.observationId })
  assert.equal(a.observation().percent, 30); assert.equal(b.observation().percent, 20)
  assert.equal(resume.observation().percent, 20)
  assert.equal(a.snapshot().current!.guesses![0].raw, 'first-model-only')
  assert.equal(b.snapshot().current!.guesses![0].raw, 'second-model-only')
  assert.equal(resume.snapshot().current!.guesses![0].raw, 'first-model-only')
})

test('all four models run concurrently with independent transcripts, results, and ordered checkpoints', async () => {
  let inFlight = 0, peak = 0
  const output = await runPool(config.models, 4, async (model, index, signal) => {
    const mock = mockOpenRouter(undefined, 10)
    progress.set(index, [])
    return runSession({ runtime, config, model, participant: 1, trials: 2, dryRun: true, quiet: true,
      directory: path.join(directory, 'model-' + index), signal,
      onProgress: p => progress.get(index)!.push(p),
      fetch: async (url, init) => {
        inFlight++; peak = Math.max(peak, inFlight)
        try {
          const r = await mock(url, init)
          return new Response((await r.text()).replaceAll('example', `model${index}guess`), { headers: r.headers })
        } finally { inFlight-- }
      },
    })
  })
  assert.equal(peak, 4)
  for (const [index, outcome] of output.entries()) {
    assert.equal(outcome.status, 'fulfilled')
    if (outcome.status !== 'fulfilled') continue
    const cp = outcome.value.checkpoint
    assert.equal(cp.status, 'complete', cp.error ?? '')
    assert.equal(cp.model.id, config.models[index].id)
    assert.deepEqual(cp.state.records.map(r => r.index), [0, 1])
    for (const record of cp.state.records) assert.deepEqual(record.guesses.map(g => g.raw), [`model${index}guess`])
    const transcript = JSON.stringify(cp.messages)
    for (let other = 0; other < 4; other++) if (other !== index) assert.ok(!transcript.includes(`model${other}guess`))
    const states = progress.get(index)!.filter(p => p.kind === 'tool-start')
    assert.deepEqual(states.filter(p => p.observation.trial === 1 && p.observation.phase === 'guess').map(p => p.observation.percent),
      [10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
  }
})

test('parallel TUI keeps a stable selected session, aggregate totals, and bounded layouts', () => {
  const d = new ParallelDashboard({ rows: 28 })
  d.pool = { total: 20, concurrency: 4, active: 4, settled: 0, pending: 16 }
  for (const [index, states] of progress) for (const p of states.slice(0, 20)) d.updateJob(p, index)
  assert.equal(d.selected, 0)
  for (const [w, h] of [[40, 12], [60, 18], [80, 24], [120, 36]]) {
    const frame = d.frame(w, h, false)
    assert.ok(frame.length <= h)
    assert.ok(frame.every(l => visibleWidth(l) <= w))
    const text = frame.join('\n')
    for (const required of ['Parallel', 'Checkpoint', 'Last guess:', 'Tool:', 'Tokens', 'Cost']) assert.ok(text.includes(required), required)
    if (w >= 80) for (const name of ['qwen3.8', 'gemma-4', 'gemini-3.8', 'gpt-6']) assert.ok(text.includes(name), name)
  }
  d.select(1); assert.equal(d.selected, 1)
  assert.ok(stripTerminalSequences(d.frame(100, 28).join('\n')).includes('google/gemma-4-31b-it'))
  d.select(-1); assert.equal(d.selected, 0)
  const final = progress.get(3)!.at(-1)!
  d.updateJob(final, 3)
  assert.equal(d.selected, 0, 'updates from other workers must not steal focus')
})

test('stopping a live pool interrupts and checkpoints every active session without starting queued work', async () => {
  const stop = new AbortController()
  let scheduled = false
  const outcomes = await runPool([0, 1, 2, 3, 4, 5], 4, async (n, _index, signal) => runSession({
    runtime, config, model: config.models[n % 4], participant: 2, trials: 2, dryRun: true, quiet: true, signal,
    directory: path.join(directory, 'stop-' + n), mockDelayMs: 50,
    onProgress: p => { if (!scheduled && p.kind === 'request' && p.requests === 2) {
      scheduled = true; setTimeout(() => stop.abort(), 10)
    } },
  }), { signal: stop.signal })
  assert.deepEqual(outcomes.map(r => r.status), ['fulfilled', 'fulfilled', 'fulfilled', 'fulfilled', 'skipped', 'skipped'])
  for (const result of outcomes.slice(0, 4)) if (result.status === 'fulfilled') {
    assert.equal(result.value.checkpoint.status, 'interrupted')
    assert.equal(result.value.checkpoint.state.records.length, 0)
    assert.ok(result.value.checkpoint.requests >= 1)
  }
})

test('a setup rejection is immediately visible and selectable while unrelated sessions remain active', async () => {
  const d = new ParallelDashboard({ rows: 28 })
  let release!: () => void
  const gate = new Promise<void>(r => { release = r })
  const pending = runPool([0, 1], 2, async (_n, index) => {
    if (index === 1) { d.updateJob(progress.get(1)![0], 1); await gate; return }
    try {
      await runSession({ runtime, config, model: { id: 'missing/not-in-pi-catalog' },
        participant: 1, trials: 1, dryRun: true, quiet: true })
    } catch (error) {
      d.failJob(0, { model: 'missing/not-in-pi-catalog', participant: 1, dryRun: true, error: String(error) })
      throw error
    }
  }, { onState: p => { d.pool = p } })
  await wait(10)
  assert.equal(d.pool.active, 1)
  assert.equal(d.pool.settled, 1)
  assert.ok(d.frame(100, 28, false).join('\n').includes('Errors 1'))
  d.select(-1); assert.equal(d.selected, 0)
  const frame = d.frame(100, 28, false).join('\n')
  assert.ok(frame.includes('missing/not-in-pi-catalog'))
  assert.ok(frame.includes('Session could not start.'))
  assert.ok(frame.includes('Other sessions continue'))
  d.select(1); assert.equal(d.selected, 1)
  d.select(-1); assert.equal(d.selected, 0)
  release()
  assert.deepEqual((await pending).map(r => r.status), ['rejected', 'fulfilled'])
})
