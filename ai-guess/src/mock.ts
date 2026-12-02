// Exercises the real Pi/OpenRouter serializer and SSE parser, with zero network calls.
import { randomUUID } from 'node:crypto'
import type { Observation } from './adapter'
import { setTimeout } from 'node:timers/promises'

export function findObservation(value: unknown): Observation | undefined {
  let found: Observation | undefined
  function walk(v: unknown) {
    if (typeof v === 'string' && v.startsWith('{')) {
      try {
        const o = JSON.parse(v)
        if (typeof o.observation_id === 'string' && Array.isArray(o.available_actions)) found = o
      } catch { /* Plain participant text is not JSON. */ }
    } else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk(value)
  return found
}
export function mockAction(obs: Observation) {
  const name = obs.phase === 'judge' ? 'judge_source' : obs.percent === 30 ? 'submit_guess' : obs.percent! < 100 ? 'show_more' : 'give_up'
  const args = { observation_id: obs.observation_id, ...(name === 'judge_source' ? { source: 'human' } : {}),
      ...(name === 'submit_guess' ? { answer: 'example' } : {}) }
  return { name, args }
}

export function mockOpenRouter(onRequest?: (payload: Record<string, any>) => void, delayMs = 0): typeof fetch {
  return async (_url, init) => {
    const payload = JSON.parse(String(init?.body))
    onRequest?.(payload)
    if (delayMs > 0) await setTimeout(delayMs, undefined, { signal: init?.signal ?? undefined })
    const obs = findObservation(payload.messages)
    if (!obs || obs.phase === 'finished') throw new Error('Mock received no active observation.')
    const { name, args } = mockAction(obs)
    const base = { id: `mock-${randomUUID()}`, object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000), model: payload.model }
    const chunks = [
      { ...base, choices: [{ index: 0, delta: { role: 'assistant', tool_calls: [{ index: 0, id: `call_${randomUUID()}`,
        type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, finish_reason: null }] },
      { ...base, choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2, cost: 0 } },
    ]
    return new Response(chunks.map(c => `data: ${JSON.stringify(c)}\n\n`).join('') + 'data: [DONE]\n\n',
      { status: 200, headers: { 'content-type': 'text/event-stream' } })
  }
}
