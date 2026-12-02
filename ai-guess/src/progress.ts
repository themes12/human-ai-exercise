import type { Observation } from './adapter'

// Operator-only snapshots. These never enter the agent's messages or tool results.
export interface RunProgress {
  kind: 'started' | 'request' | 'stream' | 'tool-start' | 'tool-end' | 'usage' | 'finished'
  at: number
  model: string
  participant: number
  dryRun: boolean
  directory: string
  status: 'running' | 'complete' | 'interrupted' | 'error'
  activity: string
  observation: Observation
  completed: number
  trials: number
  requests: number
  maxRequests: number
  totalTokens: number
  inputTokens: number
  outputTokens: number
  costUsd: number
  costKind: 'reported' | 'estimated' | 'mixed' | 'mock'
  maxCostUsd: number
  toolCalls: number
  lastGuess?: { answer: string; trial: number; percent: number; correct?: boolean }
  lastSource?: { source: 'human' | 'ai'; trial: number; correct: boolean }
  tool?: { name: string; answer?: string; source?: string; observedId?: 'current' | 'stale'; isError?: boolean }
  error?: string
}
