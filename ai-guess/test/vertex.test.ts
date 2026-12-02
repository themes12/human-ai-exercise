import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { readFileSync } from 'node:fs'
import { ROOT, loadAnnotator } from '../src/annotator'
import { readConfig } from '../src/config'
import { runSession, validateCatalog } from '../src/runner'

test('Vertex timeout measures silence between SDK chunks and preserves the checkpoint on a stall', async () => {
  const config = { ...await readConfig('models-vertex-64k.json'), timeoutMs: 50, vertexIdleTimeoutMs: 500, maxRequests: 1 }
  const options = { runtime: await loadAnnotator(), config, model: config.models[0], participant: 1,
    trials: 1, dryRun: true, quiet: true }
  for (const [delay, expected] of [[900, /Request limit reached/], [2100, /Vertex AI sent no streaming update/]] as const) {
    const directory = path.join(ROOT, 'results/tests', 'vertex-idle-' + randomUUID())
    const { checkpoint } = await runSession({ ...options, directory, mockDelayMs: delay })
    assert.match(checkpoint.error ?? '', expected)
    const saved = JSON.parse(readFileSync(path.join(directory, 'checkpoint.json'), 'utf8'))
    assert.equal(saved.observationId, checkpoint.observationId)
    assert.equal(saved.requests, 1)
  }
})

test('Vertex dry run sends one checkpoint image, required tools and medium thinking through the Google SDK', async () => {
  const config = await readConfig('models-vertex-64k.json')
  const model = config.models[0]
  await validateCatalog([model], config, async () => { throw Error('Unexpected catalog request') })
  const directory = path.join(ROOT, 'results/tests', 'vertex-' + randomUUID())
  const { checkpoint } = await runSession({ runtime: await loadAnnotator(), config, model, participant: 1,
    trials: 1, dryRun: true, directory, quiet: true })
  assert.equal(checkpoint.status, 'complete', checkpoint.error ?? '')
  assert.equal(checkpoint.state.records.length, 1)
  assert.equal(checkpoint.costUsd, 0)
  const events = readFileSync(path.join(directory, 'events.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line))
  const requests = events.filter(e => e.type === 'request')
  assert.ok(requests.length > 1)
  for (const event of requests) {
    const payload = event.data.payload
    assert.equal(payload.model, 'gemini-3.8-flash')
    assert.equal(payload.config.toolConfig.functionCallingConfig.mode, 'ANY')
    assert.equal(payload.config.thinkingConfig.thinkingLevel, 'MEDIUM')
    assert.equal(payload.config.maxOutputTokens, 65536)
    const images = [...JSON.stringify(payload).matchAll(/"inlineData":\{[^}]*\}/g)]
    assert.equal(images.length, 1)
    assert.match(images[0][0], /\[sha256:[a-f0-9]{64}\]/)
  }
})
