import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { mkdir, rename } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { loadImage, createCanvas } from '@napi-rs/canvas'
import { AnnotatorAdapter, SYSTEM_PROMPT } from '../src/adapter'
import { loadAnnotator, ROOT, sha256 } from '../src/annotator'
import { readConfig } from '../src/config'
import { findObservation, mockOpenRouter } from '../src/mock'
import { atomicJson, insideRoot, readCheckpoint } from '../src/output'
import { runSession } from '../src/runner'

const runtime = await loadAnnotator()
const config = await readConfig()
const testRoot = path.join(ROOT, 'results', 'tests', randomUUID())
const adapter = (limit = 60) => new AnnotatorAdapter(runtime, 1, limit)
test('a transient rename lock leaves the old results readable until replacement succeeds', async () => {
  await mkdir(testRoot, { recursive: true })
  const file = path.join(testRoot, 'rename-test.json')
  await atomicJson(file, { completed: 2 })
  let attempts = 0
  await atomicJson(file, { completed: 3 }, async (from, to) => {
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { completed: 2 })
    if (++attempts <= 2) throw Object.assign(new Error('sharing violation'), { code: 'EPERM' })
    await rename(from, to)
  })
  assert.equal(attempts, 3)
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { completed: 3 })
})
function act(a: AnnotatorAdapter, name: string, extra = {}) {
  return a.act(name, { observation_id: a.observationId, ...extra })
}

test('public observation contains only participant-visible fields and a real partial PNG', async () => {
  const a = adapter()
  assert.deepEqual(Object.keys(a.observation()).sort(),
    ['available_actions', 'category', 'observation_id', 'percent', 'phase', 'total_trials', 'trial'])
  const view = a.view()
  assert.deepEqual(view.details, {})
  assert.equal(view.content.length, 2)
  const text = JSON.stringify(view.content.filter(p => p.type === 'text'))
  for (const secret of [a.session.trial!.word, a.session.drawing!.id, a.session.drawing!.origin])
    assert.ok(!text.includes(secret), `secret leaked: ${secret}`)
  const img = view.content[1]
  assert.equal(img.type, 'image')
  if (img.type !== 'image') return
  const png = Buffer.from(img.data, 'base64')
  assert.equal(png.subarray(1, 4).toString(), 'PNG')
  const decoded = await loadImage(png)
  assert.equal(decoded.width, 400); assert.equal(decoded.height, 400)
  assert.notEqual(sha256(png), sha256(runtime.render(a.session.drawing!, 1)))
  const c = createCanvas(400, 400), ctx = c.getContext('2d')
  ctx.drawImage(decoded, 0, 0)
  assert.deepEqual([...ctx.getImageData(0, 0, 1, 1).data], [255, 255, 255, 255])
  assert.ok(!SYSTEM_PROMPT.includes(a.session.trial!.word))
})

test('correct guess uses original normalization, shows full image, and records judgment privately', () => {
  const a = adapter(1)
  const trial = a.session.trial!, drawing = a.session.drawing!
  const result = act(a, 'submit_guess', { answer: `  ${trial.word.toUpperCase()}  ` })
  assert.equal(a.observation().phase, 'judge'); assert.equal(a.observation().percent, 100)
  assert.equal(JSON.stringify(result).includes('"correct"'), false)
  const img = result.content.find(p => p.type === 'image')!
  if (img.type === 'image') assert.equal(img.data, runtime.render(drawing, 1).toString('base64'))
  act(a, 'judge_source', { source: trial.source })
  const record = a.snapshot().records[0]
  assert.equal(record.correct, true); assert.equal(record.answerPercent, 10)
  assert.equal(record.judgedCorrect, true); assert.equal(record.attempts, 1)
  assert.equal(a.done, true); assert.equal(a.view().content.length, 1)
  assert.equal(a.observation().phase, 'finished')
})

test('wrong guesses advance exactly one checkpoint; last wrong answer ends guessing', () => {
  const a = adapter()
  for (let step = 1; step <= 10; step++) {
    assert.equal(a.observation().percent, step * 10)
    act(a, 'submit_guess', { answer: 'notaword' })
  }
  assert.equal(a.observation().phase, 'judge')
  act(a, 'judge_source', { source: 'ai' })
  const r = a.snapshot().records[0]
  assert.equal(r.attempts, 10); assert.equal(r.correct, false)
  assert.equal(r.gaveUp, false); assert.equal(r.answerPercent, 100)
  assert.deepEqual(r.guesses.map(g => g.percent), [10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
})

test('phase guards, stale observations, invalid inputs, and skip preserve human rules', () => {
  const a = adapter()
  for (const [name, args] of [
    ['give_up', {}], ['judge_source', { source: 'ai' }], ['submit_guess', { answer: '' }],
    ['submit_guess', { answer: 'แมว' }], ['submit_guess', { answer: 7 }],
    ['show_more', { secret: true }],
  ] as const) assert.throws(() => act(a, name, args))
  assert.equal(a.observation().percent, 10)
  const old = a.observationId
  act(a, 'show_more')
  assert.throws(() => a.act('submit_guess', { observation_id: old, answer: 'cat' }), /Stale/)
  assert.equal(a.observation().percent, 20)
  assert.deepEqual(a.act('observe', { observation_id: a.observationId }), a.act('observe', {}))
  const currentId = a.observationId
  assert.deepEqual(a.act('observe', { observation_id: old }), a.act('observe', {}))
  assert.equal(a.observationId, currentId)
  assert.throws(() => a.act('show_more', { observation_id: old }), /Stale/)
  assert.equal(a.observation().percent, 20)
  while (a.observation().percent! < 100) act(a, 'show_more')
  assert.throws(() => act(a, 'show_more'))
  act(a, 'give_up')
  assert.throws(() => act(a, 'give_up'))
  assert.throws(() => act(a, 'submit_guess', { answer: 'cat' }))
  assert.throws(() => act(a, 'judge_source', { source: 'robot' }))
  act(a, 'judge_source', { source: 'human' })
  assert.equal(a.snapshot().records[0].gaveUp, true)
  assert.equal(a.snapshot().records[0].attempts, 0)
  assert.equal(a.observation().trial, 2); assert.equal(a.observation().percent, 10)
})

test('all five human plans are preserved; repeated word ordering is counterbalanced', () => {
  const ids = new Set<string>()
  for (let user = 1; user <= 5; user++) {
    const a = new AnnotatorAdapter(runtime, user)
    assert.equal(a.session.plan.length, 60)
    assert.equal(a.session.plan.slice(0, 30).filter(t => t.source === 'human').length, 15)
    assert.equal(new Set(a.session.plan.slice(0, 30).map(t => t.word)).size, 30)
    for (const t of a.session.plan) {
      assert.equal(ids.has(t.drawingId), false)
      ids.add(t.drawingId); assert.equal(t.variant, user)
      assert.equal(t.occurrence, t.index < 30 ? 1 : 2)
    }
  }
  assert.equal(ids.size, 300)
})

function inspectPayload(p: Record<string, any>) {
  assert.ok(!('parallel_tool_calls' in p)); assert.equal(p.tool_choice, 'required')
  if (p.model === 'openai/gpt-6-luna') assert.ok(!('temperature' in p))
  else assert.equal(p.temperature, config.temperature)
  assert.deepEqual(p.provider, config.provider)
  const obs = findObservation(p.messages)!
  assert.ok(obs)
  const publicText = JSON.stringify(p)
  assert.ok(!publicText.includes('rawDrawing')); assert.ok(!publicText.includes('timedDrawing'))
  assert.ok(!publicText.includes('drawingId')); assert.ok(!publicText.includes('judgedCorrect'))
  assert.ok(!publicText.includes('"correct"')); assert.ok(!publicText.includes('"origin"'))
  const plan = new AnnotatorAdapter(runtime, 1).session.plan
  const t = plan[obs.trial - 1]
  for (const d of runtime.DATA.drawings) {
    assert.ok(!publicText.includes(d.id)); assert.ok(!publicText.includes(d.origin))
  }
  const imageUrls: string[] = []
  for (const m of p.messages) if (Array.isArray(m.content))
    for (const c of m.content) if (c.type === 'image_url') imageUrls.push(c.image_url.url)
  assert.equal(imageUrls.length, 1, 'only the latest observation image is transmitted')
  const drawing = runtime.DATA.drawings.find(d => d.id === t.drawingId)!
  const expected = runtime.render(drawing, obs.percent! / 100).toString('base64')
  assert.equal(imageUrls[0], `data:image/png;base64,${expected}`, 'image matches the current checkpoint, not future ink')
}

test('real Pi serialization and SSE tool loop works for all four models, without network', async () => {
  for (const model of config.models) {
    let requests = 0
    const r = await runSession({ runtime, config, model, participant: 1, trials: 2, dryRun: true,
      directory: path.join(testRoot, model.id.replaceAll('/', '__')), quiet: true,
      fetch: mockOpenRouter(p => { inspectPayload(p); requests++ }) })
    assert.equal(r.checkpoint.status, 'complete', r.checkpoint.error ?? '')
    assert.equal(requests, 22); assert.equal(r.checkpoint.state.records.length, 2)
    assert.equal(r.checkpoint.costUsd, 0)
    const csv = readFileSync(path.join(r.directory, 'results.csv'), 'utf8')
    assert.ok(csv.includes(model.id))
    const audit = readFileSync(path.join(r.directory, 'events.jsonl'), 'utf8')
    assert.ok(audit.includes('[sha256:')); assert.ok(!audit.includes('offline-mock-key'))
    const json = JSON.parse(readFileSync(path.join(r.directory, 'results.json'), 'utf8'))
    assert.equal(json.datasetId, runtime.DATA.datasetId); assert.equal(json.dryRun, true)
    assert.ok(readdirSync(path.join(r.directory, 'images')).length >= 10)
  }
})

test('HTTP failure saves progress, resumes exact checkpoint, and does not duplicate trials', async () => {
  const mock = mockOpenRouter(inspectPayload)
  let requests = 0
  const directory = path.join(testRoot, 'resume')
  const failed = await runSession({ runtime, config, model: config.models[0], participant: 1,
    trials: 2, dryRun: true, directory, quiet: true,
    fetch: async (url, init) => ++requests === 4 ? new Response(JSON.stringify({ error: { message: 'temporary upstream failure' } }),
      { status: 503, headers: { 'content-type': 'application/json' } }) : mock(url, init),
  })
  assert.equal(failed.checkpoint.status, 'error'); assert.equal(failed.checkpoint.requests, 4)
  assert.equal(failed.checkpoint.state.current!.step, 4)
  const cp = readCheckpoint(directory)
  const r = await runSession({ runtime, config: { ...config, maxCostUsd: 8 }, model: config.models[0], participant: 1,
    trials: 2, dryRun: true, directory, resume: cp, quiet: true, fetch: mock })
  assert.equal(r.checkpoint.status, 'complete', r.checkpoint.error ?? '')
  assert.equal(r.checkpoint.requests, 23)
  assert.equal(readCheckpoint(directory).config.maxCostUsd, 8)
  assert.equal(r.checkpoint.runId, cp.runId)
  assert.deepEqual(r.checkpoint.state.records.map(r => r.index), [0, 1])
  assert.ok(!r.checkpoint.messages.some(m => m.role === 'assistant' && m.stopReason === 'error'))
  await assert.rejects(() => runSession({ runtime, config: { ...config, temperature: 0.5 },
    model: config.models[0], participant: 1, trials: 2, dryRun: true, directory, resume: cp }), /Resume rejected/)
})

test('request budget stops safely without marking unanswered drawings as wrong', async () => {
  const r = await runSession({ runtime, config: { ...config, maxRequests: 2 }, model: config.models[0],
    participant: 1, trials: 2, dryRun: true, directory: path.join(testRoot, 'budget'), quiet: true })
  assert.equal(r.checkpoint.status, 'error'); assert.match(r.checkpoint.error!, /Request limit/)
  assert.equal(r.checkpoint.state.records.length, 0); assert.equal(r.checkpoint.state.current!.step, 3)
  assert.equal(r.checkpoint.requests, 2)
})

test('local idle timeout preserves the checkpoint and allows longer active streams on resume', async () => {
  const local = { ...await readConfig('models-local.json'), localIdleTimeoutMs: 300 }
  const opts = { runtime, config: local, model: local.models[1], participant: 1, trials: 1,
    dryRun: true, quiet: true, directory: path.join(testRoot, 'local-timeout') }
  const stalled = await runSession({ ...opts, fetch: mockOpenRouter(undefined, 1000) })
  assert.equal(stalled.checkpoint.status, 'error')
  assert.match(stalled.checkpoint.error!, /no streaming update/)
  assert.equal(stalled.checkpoint.state.current!.step, 1)
  const mock = mockOpenRouter()
  let first = true
  const resumed = await runSession({ ...opts, resume: readCheckpoint(opts.directory), fetch: async (url, init) => {
    const response = await mock(url, init)
    if (!first) return response
    first = false
    const data = await response.text()
    const encoder = new TextEncoder()
    return new Response(new ReadableStream({
      async start(controller) {
        for (let i = 0; i < 6; i++) {
          await delay(80)
          controller.enqueue(encoder.encode('data: {"choices":[]}\n\n'))
        }
        controller.enqueue(encoder.encode(data))
        controller.close()
      },
    }), { headers: response.headers })
  } })
  assert.equal(resumed.checkpoint.status, 'complete', resumed.checkpoint.error ?? '')
  assert.equal(resumed.checkpoint.state.records.length, 1)
})

test('batched tool calls are all blocked before any checkpoint changes', async () => {
  const mock = mockOpenRouter()
  const r = await runSession({ runtime, config: { ...config, maxTurnsPerTrial: 2 }, model: config.models[0],
    participant: 1, trials: 1, dryRun: true, directory: path.join(testRoot, 'batch'), quiet: true,
    fetch: async (url, init) => {
      const response = await mock(url, init)
      const lines = (await response.text()).split('\n')
      const chunk = JSON.parse(lines[0].slice('data: '.length))
      const first = chunk.choices[0].delta.tool_calls[0]
      chunk.choices[0].delta.tool_calls.push({ ...first, index: 1, id: 'another_call' })
      lines[0] = 'data: ' + JSON.stringify(chunk)
      return new Response(lines.join('\n'), { headers: { 'content-type': 'text/event-stream' } })
    },
  })
  assert.equal(r.checkpoint.status, 'error'); assert.match(r.checkpoint.error!, /Turn limit/)
  assert.equal(r.checkpoint.state.current!.step, 1)
  assert.equal(r.checkpoint.state.records.length, 0)
  const events = readFileSync(path.join(r.directory, 'events.jsonl'), 'utf8')
  assert.ok(events.includes('Call exactly one tool per response'))
})

test('local Gemma records truncated thinking and applies an explicit output override only to the matching observation', async () => {
  const local = await readConfig('models-gemma-64k.json')
  const opts = { runtime, config: local, model: local.models[0], participant: 5, trials: 1,
    dryRun: true, quiet: true, directory: path.join(testRoot, 'gemma-thinking') }
  const mock = mockOpenRouter()
  let originalMessages: unknown
  const failed = await runSession({ ...opts, fetch: async (url, init) => {
    const p = JSON.parse(String(init?.body))
    const obs = findObservation(p.messages)!
    if (obs.percent !== 20) return mock(url, init)
    assert.equal(p.max_tokens, 65536)
    assert.equal(p.thinking_token_budget, undefined)
    originalMessages = p.messages
    const chunk = { choices: [{ index: 0, delta: { reasoning_content: 'unfinished' }, finish_reason: 'length' }] }
    return new Response('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } })
  } })
  assert.equal(failed.checkpoint.requests, 2)
  assert.match(failed.checkpoint.error ?? '', /output token limit/)
  const resume = readCheckpoint(opts.directory)
  const resumed = await runSession({ ...opts, resume,
    localOutputOverride: { observationId: resume.observationId, maxTokens: 131072 }, fetch: async (url, init) => {
    const p = JSON.parse(String(init?.body))
    if (findObservation(p.messages)?.percent === 20) {
      assert.deepEqual(p.messages, originalMessages)
      assert.equal(p.max_tokens, 131072)
    } else assert.equal(p.max_tokens, 65536)
    assert.equal(p.thinking_token_budget, undefined)
    return mock(url, init)
  } })
  assert.equal(resumed.checkpoint.status, 'complete', resumed.checkpoint.error ?? '')
  assert.equal(resumed.checkpoint.state.records.length, 1)
})

test('all generated artifacts stay in ai-guess', () => {
  assert.throws(() => insideRoot('../exports'))
  assert.throws(() => insideRoot(ROOT))
  assert.ok(insideRoot('results/example').startsWith(ROOT))
})
