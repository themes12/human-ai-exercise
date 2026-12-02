// Capture the real Dashboard frame from an offline Pi session for visual review.
import { createCanvas } from '@napi-rs/canvas'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { visibleWidth } from '@earendil-works/pi-tui'
import { loadAnnotator, ROOT } from '../src/annotator'
import { readConfig } from '../src/config'
import { runSession } from '../src/runner'
import { Dashboard, ParallelDashboard } from '../src/tui'
import { runPool } from '../src/pool'
import type { RunProgress } from '../src/progress'

const runtime = await loadAnnotator(), config = await readConfig()
const parallel = process.argv.includes('--parallel')
const setupFailure = parallel && process.argv.includes('--setup-failure')
const snapshots: RunProgress[] = []
let d: Dashboard, captureAt: number
if (parallel) {
  const events: { index: number; p: RunProgress }[] = []
  const latest = new Map<number, RunProgress>()
  let target = -1
  await runPool(config.models, 4, async (model, index, signal) => runSession({ runtime, config, model,
    participant: 1, trials: 2, dryRun: true, quiet: true, signal, mockDelayMs: 10 + index * 8,
    onProgress: p => {
      latest.set(index, p); events.push({ index, p })
      if (target < 0 && latest.size === 4 && [...latest.values()].every(p => (p.observation.percent ?? 0) >= 30) &&
        p.kind === 'request' && p.observation.percent! >= 60) target = events.length - 1
    },
  }))
  if (target < 0) throw new Error('Could not capture concurrent sessions.')
  const dashboard = new ParallelDashboard({ rows: 28 })
  dashboard.pool = { total: 20, active: 4, settled: 0, pending: 16, concurrency: 4 }
  for (const { index, p } of events.slice(0, target + 1)) dashboard.updateJob(p, index)
  if (setupFailure) {
    try {
      await runSession({ runtime, config, model: { id: 'missing/not-in-pi-catalog' }, participant: 1,
        trials: 2, dryRun: true, quiet: true })
    } catch (error) {
      dashboard.jobs.delete(0)
      dashboard.failJob(0, { model: 'missing/not-in-pi-catalog', participant: 1, dryRun: true, error: String(error) })
      dashboard.selected = 0
      dashboard.pool = { ...dashboard.pool, active: 3, settled: 1 }
    }
  }
  d = dashboard; captureAt = events[target].p.at
} else {
  await runSession({ runtime, config, model: config.models[0], participant: 1, trials: 2,
    dryRun: true, quiet: true, onProgress: p => snapshots.push(p) })
  const target = snapshots.findLastIndex(p => p.kind === 'request' && p.observation.trial === 1 && p.observation.percent === 60)
  d = new Dashboard({ rows: 28 })
  for (const p of snapshots.slice(0, target + 1)) d.update(p)
  captureAt = snapshots[target].at
}
const dir = path.join(ROOT, 'previews')
mkdirSync(dir, { recursive: true })
for (const [columns, rows, suffix] of [[100, 28, ''], [40, 12, '-narrow']] as const) {
  const name = 'tui' + (parallel ? '-parallel' : '') + (setupFailure ? '-error' : '') + suffix
  const frame = d.frame(columns, rows, true, captureAt)
  const canvas = createCanvas(columns * 11 + 32, rows * 24 + 32)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#0c0c0c'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  const palette: Record<string, string> = { '31': '#e74856', '32': '#16c60c', '33': '#f9f1a5', '36': '#61d6d6', '90': '#a5a5a5' }
  for (const [row, line] of frame.entries()) {
    let x = 16, color = '#cccccc', bold = false
    for (const chunk of line.split(/(\x1b\[[0-9;]*m)/)) {
      if (chunk.startsWith('\x1b[')) {
        for (const code of chunk.slice(2, -1).split(';')) {
          if (code === '0' || !code) { color = '#cccccc'; bold = false }
          if (code === '1') bold = true
          if (palette[code]) color = palette[code]
        }
      } else {
        ctx.fillStyle = color; ctx.font = `${bold ? 'bold ' : ''}18px Consolas, monospace`
        ctx.fillText(chunk, x, 16 + row * 24 + 18)
        x += visibleWidth(chunk) * 11
      }
    }
  }
  writeFileSync(path.join(dir, name + '.png'), canvas.toBuffer('image/png'))
  writeFileSync(path.join(dir, name + '.txt'), d.frame(columns, rows, false, captureAt).join('\n'))
  console.log(path.join(dir, name + '.png'))
}
