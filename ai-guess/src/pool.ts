import { getMaxListeners, setMaxListeners } from 'node:events'

export interface PoolState { total: number; concurrency: number; active: number; settled: number; pending: number }
export type PoolOutcome<T> = { status: 'fulfilled'; value: T } | { status: 'rejected'; reason: unknown } | { status: 'skipped' }

/** Bounded session concurrency. A session's request/tool/trial order stays serial. */
export async function runPool<T, R>(items: T[], concurrency: number,
  execute: (item: T, index: number, signal: AbortSignal) => Promise<R>,
  options: { signal?: AbortSignal; onState?: (state: PoolState) => void } = {}): Promise<PoolOutcome<R>[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 20) throw new Error('Concurrency must be 1–20.')
  const signal = options.signal ?? new AbortController().signal
  const previousLimit = getMaxListeners(signal)
  const workers = Math.min(concurrency, items.length)
  if (previousLimit > 0) setMaxListeners(Math.max(previousLimit, workers + 4), signal)
  const outcomes: PoolOutcome<R>[] = items.map(() => ({ status: 'skipped' }))
  let next = 0, active = 0, settled = 0
  const publish = () => {
    try { options.onState?.({ total: items.length, concurrency: workers, active, settled, pending: items.length - next }) }
    catch { /* A dashboard must not interrupt the queue. */ }
  }
  const worker = async () => {
    while (!signal.aborted && next < items.length) {
      const index = next++
      active++; publish()
      try { outcomes[index] = { status: 'fulfilled', value: await execute(items[index], index, signal) } }
      catch (reason) { outcomes[index] = { status: 'rejected', reason } }
      finally { active--; settled++; publish() }
    }
  }
  try {
    publish()
    await Promise.all(Array.from({ length: workers }, worker))
    return outcomes
  } finally {
    if (previousLimit > 0) setMaxListeners(previousLimit, signal)
  }
}
