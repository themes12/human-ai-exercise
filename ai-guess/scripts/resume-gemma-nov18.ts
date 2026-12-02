import path from 'node:path'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { createCanvas } from '@napi-rs/canvas'
import { ROOT, sha256, type AnnotatorRuntime } from '../src/annotator'
import { AnnotatorAdapter } from '../src/adapter'
import { readCheckpoint } from '../src/output'
import { runFingerprint, matchesResumeConfig, runSession, validateCatalog } from '../src/runner'
import { runPool } from '../src/pool'
import { LiveTui } from '../src/tui'

const ids = [
  '2026-11-18T18-28-50-381Z-da59ea3e', '2026-11-18T18-28-50-398Z-645e84eb',
  '2026-11-18T18-28-50-411Z-b12e9313', '2026-11-18T18-28-50-422Z-ac1dfa40',
  '2026-11-18T18-28-50-433Z-97104cb7',
]
const fingerprint = '6c256aba56f0265e5edfed252fb76e7c429fbe0fa124863ebda4ffaf17b52971'
const archive = path.join(ROOT, '.generated')
const bundle = readdirSync(archive).find(name => name.startsWith('annotator-' + fingerprint + '-') &&
  sha256(readFileSync(path.join(archive, name))) === '789d5186120527ce993b68413a0fe1ae7364e5f3a8373d15b65141cbb82baed7')
if (!bundle) throw new Error('Original Annotator bundle unavailable.')
const original = await import(pathToFileURL(path.join(archive, bundle)).href)
const style = { size: 400, pad: 28, lineWidth: 4.5, color: '#111827' }
const runtime: AnnotatorRuntime = {
  ...original, fingerprint, style,
  render(drawing, fraction) {
    const canvas = createCanvas(style.size, style.size)
    const ctx = canvas.getContext('2d')
    original.drawPartial(ctx, original.prepare(drawing.strokes), fraction, style)
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, style.size, style.size)
    return canvas.toBuffer('image/png')
  },
}
const fp = runFingerprint(runtime)
const sessions = ids.map((id, index) => {
  const participant = index + 1
  const directory = path.join(ROOT, 'results/live/google__gemma-4-31b-it', 'participant-' + participant, id)
  const cp = readCheckpoint(directory)
  if (cp.runId !== id || cp.participant !== participant || cp.dryRun || cp.trials !== 60 ||
      cp.model.id !== 'google/gemma-4-31b-it' || !matchesResumeConfig(cp, fp, cp.config)) throw new Error('Checkpoint mismatch: ' + directory)
  const adapter = new AnnotatorAdapter(runtime, participant, cp.trials, cp.state, cp.observationId)
  const image = adapter.view().content.find(p => p.type === 'image')
  if (image && !existsSync(path.join(directory, 'images', sha256(Buffer.from(image.data, 'base64')) + '.png')))
    throw new Error('Saved checkpoint image differs for P' + participant)
  console.log('P' + participant, cp.state.records.length + '/60', cp.status)
  return { cp, directory }
}).filter(s => s.cp.status !== 'complete')
if (sessions.length && !process.argv.includes('--check')) {
  await validateCatalog([sessions[0].cp.model], sessions[0].cp.config)
  const stop = new AbortController()
  const interrupt = () => stop.abort()
  const tui = process.stdout.isTTY && process.stdin.isTTY ? new LiveTui(interrupt, undefined, {parallel:true}) : undefined
  process.once('SIGINT', interrupt)
  process.once('SIGTERM', interrupt)
  let outcomes
  try {
    tui?.start()
    outcomes = await runPool(sessions, 5, async ({cp, directory}, index, signal) => {
      try {
        const r = await runSession({runtime, config:cp.config, model:cp.model, participant:cp.participant,
          localOutputOverride: cp.runId === ids[1] ? { observationId: '778ca46f-7d24-4f4d-aa1c-40be35ecc301', maxTokens: 131072 } : undefined,
          trials:cp.trials, dryRun:false, directory, resume:cp, quiet:!!tui, signal, onProgress:p=>tui?.updateSession(p,index)})
        return 'P' + cp.participant + ' ' + r.checkpoint.status + ' ' + (r.checkpoint.error ?? '')
      } catch (error) {
        tui?.failSession(index,{model:cp.model.id,participant:cp.participant,dryRun:false,error:String(error)})
        throw error
      }
    }, {signal:stop.signal,onState:tui?.setPool})
  } finally {
    tui?.stop()
    process.off('SIGINT',interrupt)
    process.off('SIGTERM',interrupt)
  }
  for (const outcome of outcomes) {
    if (outcome.status === 'fulfilled') console.log(outcome.value)
    if (outcome.status === 'rejected') console.error(String(outcome.reason))
  }
  if (stop.signal.aborted) process.exitCode = 130
  else if (outcomes.some(o=>o.status==='rejected' || (o.status==='fulfilled' && o.value.includes(' error ')))) process.exitCode=1
}
