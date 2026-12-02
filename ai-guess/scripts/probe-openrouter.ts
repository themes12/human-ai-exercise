// One real image + tool-calling response per model. Never executes tools or writes trial records.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { createModels } from '@earendil-works/pi-ai'
import { openrouterProvider } from '@earendil-works/pi-ai/providers/openrouter'
import { AnnotatorAdapter, SYSTEM_PROMPT } from '../src/adapter'
import { loadAnnotator, ROOT } from '../src/annotator'
import { readConfig } from '../src/config'
import { configureOpenRouterPayload, modelTemperature } from '../src/openrouter'
import { auditPayload } from '../src/output'
import { validateCatalog } from '../src/runner'

const { values } = parseArgs({ options: { model: { type: 'string' } } })
if (existsSync(path.join(ROOT, '.env'))) process.loadEnvFile(path.join(ROOT, '.env'))
const key = process.env.OPENROUTER_API_KEY
if (!key) throw new Error('Set OPENROUTER_API_KEY first.')
const config = await readConfig()
const specs = !values.model || values.model === 'all' ? config.models : [config.models.find(m => m.id === values.model) ?? { id: values.model }]
await validateCatalog(specs, config)
const runtime = await loadAnnotator(), models = createModels()
models.setProvider(openrouterProvider())
const directory = path.join(ROOT, 'results/diagnostics', 'probe-' + new Date().toISOString().replace(/[:.]/g, '-'))
mkdirSync(directory, { recursive: true })
const reports: unknown[] = []
for (const spec of specs) {
  console.log('Probing one image/tool response: ' + spec.id)
  const adapter = new AnnotatorAdapter(runtime, 1, 1)
  const model = models.getModel('openrouter', spec.id)
  if (!model) throw new Error('Unknown Pi catalog model: ' + spec.id)
  const result = await models.completeSimple(model, {
    systemPrompt: SYSTEM_PROMPT,
    tools: adapter.tools(),
    messages: [{ role: 'user', content: adapter.view().content, timestamp: Date.now() }],
  }, {
    apiKey: key, reasoning: config.thinkingLevel === 'off' ? undefined : config.thinkingLevel,
    temperature: modelTemperature(config, spec),
    maxTokens: config.maxTokens, maxRetries: 0, timeoutMs: config.timeoutMs, signal: AbortSignal.timeout(config.timeoutMs),
    onPayload: payload => {
      const configured = configureOpenRouterPayload(payload, config, spec)
      writeFileSync(path.join(directory, spec.id.replaceAll('/', '__') + '.request.json'), JSON.stringify(auditPayload(configured), null, 2))
      return configured
    },
  })
  const calls = result.content.filter(p => p.type === 'toolCall')
  const report = { model: spec.id, ok: result.stopReason === 'toolUse' && calls.length === 1,
    stopReason: result.stopReason, tool: calls.map(p => p.name), tokens: result.usage.totalTokens,
    costUsd: result.usage.cost.total, error: result.errorMessage?.replaceAll(key, '[REDACTED]') }
  reports.push(report)
  console.log(JSON.stringify(report))
  writeFileSync(path.join(directory, 'report.json'), JSON.stringify({ diagnostic: true, experimentRecords: false, reports }, null, 2))
  if (!report.ok) process.exitCode = 1
}
console.log('Diagnostics saved: ' + directory)
