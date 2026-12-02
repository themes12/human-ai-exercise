import { rename } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync, realpathSync, openSync, closeSync, unlinkSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import type { AgentMessage } from '@earendil-works/pi-agent-core'
import type { UserState, TrialRecord } from '../../annotate-app/src/lib/types'
import type { Config, ModelSpec } from './config'
import { ROOT, sha256 } from './annotator'

export interface Checkpoint {
  format: 'ai-guess/v1'; runId: string; model: ModelSpec; participant: number; trials: number; dryRun: boolean
  status: 'running' | 'complete' | 'interrupted' | 'error'; error?: string
  startedAt: string; updatedAt: string; fingerprint: string; experimentHash: string; config: Config
  state: UserState; observationId: string; messages: AgentMessage[]
  requests: number; trialTurns: number; costUsd: number; totalTokens: number
  refreshStaleGuesses?: boolean
}
export function experimentHash(fingerprint: string, config: Config, prompt: string): string {
  return sha256(JSON.stringify({ fingerprint, config, prompt }))
}
export function insideRoot(directory: string): string {
  const absolute = path.resolve(ROOT, directory)
  // Resolve existing ancestors as well, so junctions cannot send outputs outside ai-guess.
  let ancestor = absolute
  const tail: string[] = []
  while (!existsSync(ancestor)) { tail.unshift(path.basename(ancestor)); ancestor = path.dirname(ancestor) }
  const resolved = path.join(realpathSync(ancestor), ...tail)
  const rel = path.relative(realpathSync(ROOT), resolved)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Output directory must be a subfolder of ai-guess.')
  return resolved
}
export async function atomicJson(file: string, data: unknown, replace = rename) {
  writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2) + '\n', 'utf8')
  // A reader on Windows can briefly prevent replacement. Keep the previous
  // file readable and retry only the rename, yielding to the other sessions.
  for (let attempt = 0; ; attempt++) {
    try {
      await replace(`${file}.tmp`, file)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (attempt >= 8 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) throw error
      await delay(Math.min(20 * 2 ** attempt, 400))
    }
  }
}
export function readCheckpoint(directory: string): Checkpoint {
  const data = JSON.parse(readFileSync(path.join(insideRoot(directory), 'checkpoint.json'), 'utf8'))
  if (data.format !== 'ai-guess/v1') throw new Error('Unsupported checkpoint format.')
  return data
}
// Keep the exact text/tool schema of the outbound payload, replacing image bytes with hashes.
export function auditPayload(value: unknown): unknown {
  if (typeof value === 'string' && value.startsWith('data:image/')) {
    const [prefix, bytes] = value.split(',')
    return `${prefix},[sha256:${createHash('sha256').update(Buffer.from(bytes, 'base64')).digest('hex')}]`
  }
  if (value && typeof value === 'object' && 'mimeType' in value && typeof value.mimeType === 'string' &&
      value.mimeType.startsWith('image/') && 'data' in value && typeof value.data === 'string')
    return { ...value, data: '[sha256:' + sha256(Buffer.from(value.data, 'base64')) + ']' }
  if (Array.isArray(value)) return value.map(auditPayload)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, auditPayload(v)]))
  return value
}
export class RunOutput {
  constructor(readonly directory: string) {
    insideRoot(directory)
    mkdirSync(path.join(directory, 'images'), { recursive: true })
  }
  acquireLock(): () => void {
    const file = path.join(this.directory, 'runner.lock')
    if (existsSync(file)) {
      const pid = Number(readFileSync(file, 'utf8'))
      if (!Number.isInteger(pid) || pid < 1) throw new Error('Invalid runner.lock; inspect it before resuming.')
      let active = true
      try { process.kill(pid, 0) } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ESRCH') active = false }
      if (active) throw new Error('This run is already open in another process.')
      unlinkSync(file)
    }
    const fd = openSync(file, 'wx')
    try { writeFileSync(fd, String(process.pid)) } finally { closeSync(fd) }
    return () => unlinkSync(file)
  }
  event(type: string, data: unknown) {
    appendFileSync(path.join(this.directory, 'events.jsonl'), JSON.stringify({ at: new Date().toISOString(), type, data }) + '\n')
  }
  saveImage(data: string) {
    const image = Buffer.from(data, 'base64')
    const name = sha256(image) + '.png'
    const file = path.join(this.directory, 'images', name)
    if (!existsSync(file)) writeFileSync(file, image)
    return name
  }
  async save(c: Checkpoint) {
    c.updatedAt = new Date().toISOString()
    await atomicJson(path.join(this.directory, 'checkpoint.json'), c)
    const records = c.state.records
    const scored = records.filter(r => !('skipReason' in r))
    const skippedTrials = records.length - scored.length
    const skipCounts = skippedTrials ? { skippedTrials } : {}
    await atomicJson(path.join(this.directory, 'results.json'), {
      format: c.format, runId: c.runId, datasetId: this.datasetId,
      model: c.model.id, participant: c.participant, dryRun: c.dryRun, status: c.status,
      fingerprint: c.fingerprint, experimentHash: c.experimentHash, config: c.config,
      startedAt: c.startedAt, updatedAt: c.updatedAt, requests: c.requests,
      totalTokens: c.totalTokens, costUsd: c.costUsd, completedTrials: scored.length, ...skipCounts, plannedTrials: c.trials,
      error: c.error, records,
    })
    const mean = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
    await atomicJson(path.join(this.directory, 'summary.json'), {
      model: c.model.id, participant: c.participant, dryRun: c.dryRun, status: c.status,
      completedTrials: scored.length, ...skipCounts, plannedTrials: c.trials,
      wordAccuracy: mean(scored.map(r => Number(r.correct))), sourceAccuracy: mean(scored.map(r => Number(r.judgedCorrect))),
      meanPercentWhenCorrect: mean(scored.filter(r => r.correct).map(r => r.answerPercent)),
      requests: c.requests, totalTokens: c.totalTokens, costUsd: c.costUsd,
    })
    this.csv(c, records)
  }
  datasetId = ''
  private csv(c: Checkpoint, records: TrialRecord[]) {
    const fields: (keyof TrialRecord | 'skipReason')[] = ['index', 'drawingId', 'word', 'category', 'source', 'variant', 'occurrence',
      'answer', 'answerRaw', 'gaveUp', 'correct', 'answerStep', 'answerPercent', 'attempts', 'guesses',
      'judgedSource', 'judgedCorrect', 'shownAt', 'stepTimes', 'answeredAt', 'judgedAt', 'answerMs', 'judgeMs']
    if (records.some(r => 'skipReason' in r)) fields.push('skipReason')
    const cell = (v: unknown) => '"' + String(typeof v === 'object' ? JSON.stringify(v) : v ?? '').replaceAll('"', '""') + '"'
    const rows: unknown[][] = [['runId', 'datasetId', 'model', 'participant', 'dryRun', ...fields],
      ...records.map(r => [c.runId, this.datasetId, c.model.id, c.participant, c.dryRun, ...fields.map(f => f === 'skipReason' ? ('skipReason' in r ? r.skipReason : '') : r[f])])]
    writeFileSync(path.join(this.directory, 'results.csv'), '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n')
  }
}
