import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readConfig } from '../src/config'
import { configureOpenRouterPayload } from '../src/openrouter'
import { validateCatalog } from '../src/runner'
import fixture from './fixtures/openrouter-endpoints.json'
import original from './fixtures/qwen-404-parameters.json'

const config = await readConfig()
test('direct models preflight against their own catalog and send the served ID and local token cap', async () => {
  const local = await readConfig('models-local.json')
  for (const model of local.models.filter(m => m.endpoint)) {
    const endpoint = model.endpoint!
    await validateCatalog([model], local, async url => {
      assert.equal(url, endpoint.baseUrl + '/models')
      return Response.json({ data: [{ id: endpoint.model }] })
    })
    const p = configureOpenRouterPayload({ max_completion_tokens: 32768, reasoning: { effort: 'medium' } }, local, model)
    assert.equal(p.model, endpoint.model)
    assert.equal(p.max_tokens, 32768)
    assert.equal(p.reasoning_effort, 'medium')
    for (const field of ['provider', 'usage', 'reasoning', 'max_completion_tokens']) assert.ok(!(field in p))
  }
})
const parameterFields = new Set(['tools', 'tool_choice', 'parallel_tool_calls', 'reasoning', 'reasoning_effort',
  'temperature', 'max_tokens', 'max_completion_tokens'])
function compatibleEndpoints(id: string, payload: Record<string, unknown>) {
  const required = Object.keys(payload).filter(k => parameterFields.has(k) && payload[k] !== undefined)
    .map(k => k === 'max_completion_tokens' ? 'max_tokens' : k)
  return fixture.models.find(m => m.id === id)!.endpoints.filter(e => required.every(p => e.supported_parameters.includes(p)))
}

test('the actual failed Qwen parameter set has no compatible endpoint; the repaired request has candidates', () => {
  assert.equal(original.parallel_tool_calls, false)
  assert.equal(compatibleEndpoints(config.models[0].id, original).length, 0)
  const fixed = configureOpenRouterPayload(structuredClone(original), config, config.models[0])
  assert.ok(compatibleEndpoints(config.models[0].id, fixed).length > 0)
  assert.ok(!('parallel_tool_calls' in fixed))
  assert.equal((fixed.provider as Record<string, unknown>).require_parameters, true)
  assert.equal(fixed.tool_choice, 'required')
  assert.deepEqual(fixed.tools, original.tools)
})

test('all configured models have endpoint candidates; Luna explicitly omits temperature', () => {
  for (const model of config.models) {
    const fixed = configureOpenRouterPayload(structuredClone(original), config, model)
    assert.ok(compatibleEndpoints(model.id, fixed).length > 0, model.id)
    if (model.id === 'openai/gpt-6-luna') assert.ok(!('temperature' in fixed))
    else assert.equal(fixed.temperature, 0)
  }
  const luna = config.models.find(m => m.id === 'openai/gpt-6-luna')!
  assert.equal(compatibleEndpoints(luna.id, { ...configureOpenRouterPayload(structuredClone(original), config, luna), temperature: 0 }).length, 0)
})

function catalogFetch(): typeof fetch {
  return async url => {
    const endpoint = String(url).match(/\/models\/(.+)\/endpoints$/)?.[1]
    if (endpoint) return Response.json({ data: fixture.models.find(m => m.id === endpoint) })
    return Response.json({ data: fixture.models.map(m => ({ id: m.id, architecture: { input_modalities: ['text', 'image'] },
      supported_parameters: [...new Set(m.endpoints.flatMap(e => e.supported_parameters))] })) })
  }
}
test('preflight verifies the combined endpoint parameters and catches unsupported temperature before inference', async () => {
  await validateCatalog(config.models, config, catalogFetch())
  await assert.rejects(() => validateCatalog([{ id: 'openai/gpt-6-luna' }], config, catalogFetch()), /no endpoint.*temperature/)
})
