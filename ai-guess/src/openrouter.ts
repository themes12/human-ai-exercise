import type { Config, ModelSpec } from './config'

export function modelTemperature(config: Config, spec: ModelSpec): number | undefined {
  return spec.temperature === null ? undefined : spec.temperature ?? config.temperature
}

export function configureOpenRouterPayload(payload: unknown, config: Config, spec: ModelSpec): Record<string, unknown> {
  const p = payload as Record<string, unknown>
  p.model = spec.endpoint?.model ?? spec.id
  p.tool_choice = 'required'
  // OpenRouter's require_parameters filter rejects this even when it is false on
  // endpoints that don't advertise it. Single-action execution is enforced locally.
  delete p.parallel_tool_calls
  const temperature = modelTemperature(config, spec)
  if (temperature === undefined) delete p.temperature
  else p.temperature = temperature
  if (spec.endpoint) {
    delete p.provider
    delete p.usage
    delete p.reasoning
    delete p.max_completion_tokens
    p.max_tokens = Math.min(config.maxTokens, spec.endpoint.maxTokens)
    p.reasoning_effort = config.thinkingLevel === 'off' ? 'none' : config.thinkingLevel
    return p
  }
  p.provider = { ...config.provider, ...(spec.providerOrder ? { order: spec.providerOrder } : {}) }
  p.usage = { include: true }
  return p
}
