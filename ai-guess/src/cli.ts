import { parseArgs } from 'node:util'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { loadAnnotator, ROOT } from './annotator'
import { readConfig } from './config'
import { insideRoot, readCheckpoint, type Checkpoint } from './output'
import { matchesResumeConfig, runFingerprint, runSession, validateCatalog } from './runner'
import { LiveTui } from './tui'
import type { ModelSpec } from './config'
import { runPool } from './pool'

const HELP = `AI Guess — Pi Agent Core + OpenRouter / Vertex AI

Run from ai-guess:
  npm run tui:demo
  npm run dry-run -- --trials 2
  npm start -- --model qwen/qwen3.8-27b --participant 1 --trials 2
  npm start -- --model all --participant all --concurrency 4
  npm start -- --resume results/live/<model>/participant-1/<run-id>
  npm start -- --list-models

Options:
  --model ID|all|local  Select an ID, all models, or just the configured direct endpoints
  --participant 1..5|all  Default: 1 (same seeded 60-trial plan as that human participant)
  --trials 1..60       Default: 60; small values are smoke tests, not full experiments
  --concurrency 1..20  Parallel independent sessions, default: 4; trials within each session stay serial
  --config FILE        Relative to ai-guess, default models.json
  --dry-run            Mock provider stream; no external API calls or charges, results labelled dryRun
  --resume DIRECTORY   Resume a saved run, with identical code/data/config and history
  --continue           Use the newest matching run per model/participant; skip completed, start missing
  --refresh-stale-guesses  Return the current view alongside rejected stale guesses
  --list-models        Validate configured IDs against their serving endpoints
  --tui                Require an interactive terminal dashboard (default when stdin/stdout are TTYs)
  --no-tui             Plain text progress, suitable for redirected output
  --demo-delay MS      Dry-run response delay, 0–5000 ms (TUI default: 250; plain default: 0)
  --help

API key: OPENROUTER_API_KEY in the environment or ai-guess/.env.
Results include answer keys for the organizer. They are never sent to the model.
`
async function main() {
  const { values: v } = parseArgs({ options: {
    model: { type: 'string' }, participant: { type: 'string' }, trials: { type: 'string' },
    config: { type: 'string' }, resume: { type: 'string' }, continue: { type: 'boolean' },
    concurrency: { type: 'string' }, 'refresh-stale-guesses': { type: 'boolean' },
    tui: { type: 'boolean' }, 'no-tui': { type: 'boolean' }, 'demo-delay': { type: 'string' },
    'dry-run': { type: 'boolean' }, 'list-models': { type: 'boolean' }, help: { type: 'boolean' },
  } })
  if (v.help) { console.log(HELP); return }
  if (v.resume && v.continue) throw new Error('Choose --resume or --continue.')
  const concurrency = Number(v.concurrency ?? 4)
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 20) throw new Error('--concurrency must be an integer from 1 to 20.')
  if (v.tui && v['no-tui']) throw new Error('Choose --tui or --no-tui, not both.')
  const interactive = !!process.stdout.isTTY && !!process.stdin.isTTY
  if (v.tui && !interactive) throw new Error('--tui needs an interactive terminal. Open PowerShell/Windows Terminal, or use --no-tui for redirected output.')
  const useTui = !v['no-tui'] && interactive && (v.tui || process.env.TERM !== 'dumb')
  const delay = v['demo-delay'] === undefined ? undefined : Number(v['demo-delay'])
  if (delay !== undefined && (!Number.isInteger(delay) || delay < 0 || delay > 5000)) throw new Error('--demo-delay must be an integer from 0 to 5000 ms.')
  const env = path.join(ROOT, '.env')
  if (existsSync(env)) process.loadEnvFile(env)
  const config = await readConfig(v.config)
  if (v['list-models']) {
    await validateCatalog(config.models, config)
    for (const m of config.models) console.log(`${m.id}: ${m.vertex ? "Vertex AI (Pi catalog), " + m.vertex.location : m.endpoint ? m.endpoint.baseUrl + " / " + m.endpoint.model : "image + tools supported"}`)
    return
  }
  const runtime = await loadAnnotator()
  const sessions: { model: ModelSpec; participant: number; trials: number; dryRun: boolean;
    resume?: Checkpoint; directory?: string }[] = []
  if (v.resume) {
    if (v.model || v.participant || v.trials || v['dry-run']) throw new Error('--resume uses saved model/participant/trials/mode; omit those flags.')
    const cp = readCheckpoint(v.resume)
    sessions.push({ model: cp.model, participant: cp.participant, trials: cp.trials,
      dryRun: cp.dryRun, resume: cp, directory: insideRoot(v.resume) })
  } else {
    const specs = !v.model ? [config.models[0]] : v.model === 'all' ? config.models :
      v.model === 'local' ? config.models.filter(m => m.endpoint) :
      [config.models.find(m => m.id === v.model) ?? { id: v.model }]
    if (!specs.length) throw new Error('No local endpoints in this config. Use --config models-local.json.')
    const participants = v.participant === 'all' ? [1, 2, 3, 4, 5] : [Number(v.participant ?? 1)]
    const trials = Number(v.trials ?? 60)
    if (participants.some(p => !Number.isInteger(p) || p < 1 || p > 5) || !Number.isInteger(trials) || trials < 1 || trials > 60)
      throw new Error('Participant must be 1–5 or all; trials must be 1–60.')
    if (!v['dry-run']) {
      if (specs.some(m => !m.endpoint && !m.vertex) && !process.env.OPENROUTER_API_KEY) throw new Error('Set OPENROUTER_API_KEY in ai-guess/.env or the environment first. Use npm run dry-run to test offline.')
      await validateCatalog(specs, config)
    }
    const dryRun = !!v['dry-run']
    const fingerprint = v.continue ? runFingerprint(runtime) : undefined
    for (const participant of participants) for (const model of specs) {
      let directory: string | undefined
      if (fingerprint) {
        const base = insideRoot(path.join('results', dryRun ? 'dry-run' : 'live', model.id.replaceAll('/', '__'), `participant-${participant}`))
        const entries = existsSync(base) ? readdirSync(base, { withFileTypes: true }) : []
        for (const name of entries.filter(e => e.isDirectory()).map(e => e.name).sort().reverse()) {
          const candidate = path.join(base, name)
          if (!existsSync(path.join(candidate, 'checkpoint.json'))) continue
          const cp = readCheckpoint(candidate)
          if (!matchesResumeConfig(cp, fingerprint, config) || cp.trials !== trials || cp.participant !== participant ||
              cp.dryRun !== dryRun || JSON.stringify(cp.model) !== JSON.stringify(model)) continue
          directory = candidate
          if (cp.status === 'complete') console.log(`Already complete: ${directory}`)
          else {
            sessions.push({ model, participant, trials, dryRun, directory, resume: cp })
            console.log(`Continue ${model.id} P${participant}: ${cp.state.records.length}/${trials} trials saved.`)
          }
          break
        }
      }
      if (!directory) sessions.push({ model, participant, trials, dryRun })
    }
  }
  if (!sessions.length) return
  if (delay !== undefined && sessions.some(s => !s.dryRun)) throw new Error('--demo-delay is only available with dry runs.')
  const stop = new AbortController()
  const tui = useTui ? new LiveTui(() => stop.abort(), undefined, { parallel: sessions.length > 1 }) : undefined
  const summaries: string[] = []
  const interrupt = () => stop.abort()
  process.once('SIGINT', interrupt); process.once('SIGTERM', interrupt)
  try {
    tui?.start()
    if (!tui) console.log(`Running ${sessions.length} session(s), concurrency ${Math.min(concurrency, sessions.length)}.`)
    const outcomes = await runPool(sessions, concurrency, async (session, index, signal) => {
      try {
        const result = await runSession({ runtime, config, ...session, quiet: !!tui,
        onProgress: p => tui?.updateSession(p, index), signal, refreshStaleGuesses: v['refresh-stale-guesses'],
        mockDelayMs: delay ?? (useTui ? 250 : 0) })
        const summary = `${result.checkpoint.status}: ${result.directory}`
        if (tui) summaries.push(summary)
        else console.log(summary)
        return result
      } catch (error) {
        let message = String(error instanceof Error ? error.message : error)
        const key = process.env.OPENROUTER_API_KEY
        if (key) message = message.replaceAll(key, '[REDACTED]')
        const summary = `${session.model.id} / participant ${session.participant}: ${message}`
        tui?.failSession(index, { model: session.model.id, participant: session.participant, dryRun: session.dryRun, error: message })
        if (tui) summaries.push('error: ' + summary)
        else console.error('error: ' + summary)
        throw new Error(summary)
      }
    }, { signal: stop.signal, onState: tui?.setPool })
    const errors: string[] = []
    for (const outcome of outcomes) {
      if (outcome.status === 'rejected') errors.push(String(outcome.reason instanceof Error ? outcome.reason.message : outcome.reason))
      if (outcome.status === 'fulfilled' && outcome.value.checkpoint.status === 'error')
        errors.push(outcome.value.checkpoint.error ?? 'Session failed.')
    }
    if (stop.signal.aborted) process.exitCode = 130
    else if (errors.length) throw new Error(`${errors.length} session(s) failed. Other sessions were allowed to finish.\n` + errors.join('\n'))
  } finally {
    process.off('SIGINT', interrupt); process.off('SIGTERM', interrupt)
    tui?.stop()
    for (const summary of summaries) console.log(summary)
  }
}
main().catch(error => {
  const key = process.env.OPENROUTER_API_KEY
  console.error(key ? String(error.message ?? error).replaceAll(key, '[REDACTED]') : String(error.message ?? error))
  process.exitCode = 1
})
