import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { ThinkingLevel } from '@earendil-works/pi-agent-core'
import { ROOT } from './annotator'

export interface DirectEndpoint { baseUrl: string; model: string; maxTokens: number }
export interface ModelSpec { vertex?: { project: string; location: string }; endpoint?: DirectEndpoint; id: string; providerOrder?: string[]; temperature?: number | null }
export interface Config {
  models: ModelSpec[]; temperature: number; maxTokens: number; thinkingLevel: ThinkingLevel
  localIdleTimeoutMs?: number; vertexIdleTimeoutMs?: number; timeoutMs: number; maxRequests: number; maxTurnsPerTrial: number; maxCostUsd: number
  history: 'session-text-latest-image'
  provider: { allow_fallbacks: boolean; require_parameters: boolean }
}
export async function readConfig(filename = 'models.json'): Promise<Config> {
  const c = JSON.parse(await readFile(path.resolve(ROOT, filename), 'utf8')) as Config
  if (!Array.isArray(c.models) || !c.models.length || c.models.some(m =>
    typeof m.id !== 'string' || !/^[a-z0-9_.-]+\/[a-z0-9_.:-]+$/i.test(m.id) ||
    (m.id.startsWith('vertex/') !== !!m.vertex) ||
    (m.vertex && (m.endpoint || m.providerOrder || !/^[a-z][a-z0-9-]+$/.test(m.vertex.project ?? '') ||
      !/^[a-z][a-z0-9-]*$/.test(m.vertex.location ?? ''))) ||
    (m.endpoint !== undefined && (!m.endpoint || typeof m.endpoint.baseUrl !== 'string' ||
      !/^https?:\/\/[^@/?#\s]+(?:\/[^?#\s]*)?\/v1$/.test(m.endpoint.baseUrl) || !m.endpoint.model ||
      !Number.isInteger(m.endpoint.maxTokens) || m.endpoint.maxTokens < 1)) ||
    (m.providerOrder !== undefined && (!Array.isArray(m.providerOrder) || !m.providerOrder.length || m.providerOrder.some(p => typeof p !== 'string'))) ||
    (m.temperature !== undefined && m.temperature !== null && (!Number.isFinite(m.temperature) || m.temperature < 0 || m.temperature > 2))))
    throw new Error('Config models must contain explicit OpenRouter model IDs and optional providerOrder arrays.')
  for (const k of ['maxTokens', 'timeoutMs', 'maxRequests', 'maxTurnsPerTrial'] as const)
    if (!Number.isInteger(c[k]) || c[k] <= 0) throw new Error(`Config ${k} must be a positive integer.`)
  for (const key of ['localIdleTimeoutMs', 'vertexIdleTimeoutMs'] as const) {
    const value = c[key]
    if (value !== undefined && (!Number.isInteger(value) || value <= 0)) throw new Error(key + ' must be a positive integer.')
  }
  if (!Number.isFinite(c.temperature) || c.temperature < 0 || c.temperature > 2 ||
      !Number.isFinite(c.maxCostUsd) || c.maxCostUsd <= 0) throw new Error('Invalid temperature or cost limit.')
  if (!['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'].includes(c.thinkingLevel)) throw new Error('Invalid thinkingLevel.')
  if (c.history !== 'session-text-latest-image' || c.provider?.allow_fallbacks !== false || c.provider?.require_parameters !== true)
    throw new Error('Use session-text-latest-image history, allow_fallbacks:false, require_parameters:true.')
  return c
}
