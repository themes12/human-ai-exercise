import { Agent, type AgentMessage } from '@earendil-works/pi-agent-core'
import { createModels, type Model, type Api, type TextContent, type ImageContent } from '@earendil-works/pi-ai'
import { FunctionCallingConfigMode, type GenerateContentParameters } from '@google/genai'
import { googleVertexProvider } from '@earendil-works/pi-ai/providers/google-vertex'
import { startVertexMock } from './vertex-mock'
import { openrouterProvider } from '@earendil-works/pi-ai/providers/openrouter'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Config, ModelSpec } from './config'
import { AnnotatorAdapter, SYSTEM_PROMPT } from './adapter'
import { ROOT, sha256, type AnnotatorRuntime } from './annotator'
import { mockOpenRouter } from './mock'
import { auditPayload, experimentHash, insideRoot, RunOutput, type Checkpoint } from './output'
import type { RunProgress } from './progress'
import { configureOpenRouterPayload, modelTemperature } from './openrouter'
import compatibleHarnesses from '../resume-compat.json' with { type: 'json' }

export interface RunOptions {
  localOutputOverride?: { observationId: string; maxTokens: number }
  runtime: AnnotatorRuntime; config: Config; model: ModelSpec; participant: number
  trials: number; dryRun: boolean; directory?: string; resume?: Checkpoint
  fetch?: typeof fetch; quiet?: boolean
  onProgress?: (progress: RunProgress) => void
  signal?: AbortSignal
  mockDelayMs?: number
  refreshStaleGuesses?: boolean
}
export function latestImageOnly(messages: AgentMessage[]): AgentMessage[] {
  let lastMessage = -1, lastPart = -1
  messages.forEach((m, i) => {
    if (Array.isArray(m.content)) m.content.forEach((p, j) => {
      if (p.type === 'image') { lastMessage = i; lastPart = j }
    })
  })
  return messages.map((m, i) => {
    if (!Array.isArray(m.content)) return m
    return { ...m, content: m.content.map((p, j) => p.type === 'image' && (i !== lastMessage || j !== lastPart)
      ? { type: 'text', text: '[Earlier image omitted; the latest image is attached.]' } : p) } as AgentMessage
  })
}
function harnessHash() {
  const dir = path.join(ROOT, 'src')
  const digest = sha256(readdirSync(dir).filter(f => f.endsWith('.ts')).sort().map(f =>
    f + '\n' + readFileSync(path.join(dir, f), 'utf8')).join('\n') + readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'))
  return (compatibleHarnesses as Record<string, string>)[digest] ?? digest
}
export function runFingerprint(runtime: AnnotatorRuntime) {
  return sha256(runtime.fingerprint + harnessHash())
}
export function matchesResumeConfig(cp: Checkpoint, fingerprint: string, config: Config) {
  // Compare using the saved budget so an increased spending limit can reuse the same experiment.
  const savedBudget = cp.config.maxCostUsd
  const savedTurnLimit = cp.config.maxTurnsPerTrial
  return config.maxCostUsd >= savedBudget && config.maxTurnsPerTrial >= savedTurnLimit && cp.fingerprint === fingerprint &&
    cp.experimentHash === experimentHash(fingerprint, { ...config, maxCostUsd: savedBudget, maxTurnsPerTrial: savedTurnLimit }, SYSTEM_PROMPT)
}
export async function validateCatalog(specs: ModelSpec[], config?: Config, fetcher: typeof fetch = fetch): Promise<void> {
  for (const spec of specs) {
    if (spec.vertex) {
      const models = createModels()
      models.setProvider(googleVertexProvider())
      if (!models.getModel('google-vertex', spec.id.slice(7))?.input.includes('image'))
        throw new Error('Missing Vertex image model in Pi catalog: ' + spec.id)
      continue
    }
    if (!spec.endpoint) continue
    const response = await fetcher(spec.endpoint.baseUrl + '/models', { signal: AbortSignal.timeout(20000) })
    if (!response.ok) throw new Error(spec.id + ': local model catalog HTTP ' + response.status)
    const catalog = await response.json() as { data: { id: string }[] }
    if (!catalog.data.some(m => m.id === spec.endpoint!.model))
      throw new Error('Model missing at ' + spec.endpoint.baseUrl + ': ' + spec.endpoint.model)
  }
  specs = specs.filter(spec => !spec.endpoint && !spec.vertex)
  if (!specs.length) return
  const r = await fetcher('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`OpenRouter catalog HTTP ${r.status}`)
  const body = await r.json() as { data: { id: string; architecture: { input_modalities: string[] }; supported_parameters: string[] }[] }
  for (const spec of specs) {
    const m = body.data.find(m => m.id === spec.id)
    if (!m?.architecture.input_modalities.includes('image') || !['tools', 'tool_choice'].every(p => m.supported_parameters.includes(p)))
      throw new Error(`${spec.id} must exist in OpenRouter and support images, tools, and tool_choice.`)
  }
  if (config) {
    const checks = await Promise.allSettled(specs.map(async spec => {
      const response = await fetcher(`https://openrouter.ai/api/v1/models/${spec.id}/endpoints`, { signal: AbortSignal.timeout(20000) })
      if (!response.ok) throw new Error(`${spec.id}: endpoint catalog HTTP ${response.status}`)
      const body = await response.json() as { data: { endpoints: { supported_parameters: string[] }[] } }
      const required = ['tools', 'tool_choice', 'reasoning', 'max_tokens',
        ...(modelTemperature(config, spec) === undefined ? [] : ['temperature'])]
      if (!body.data.endpoints.some(e => required.every(p => e.supported_parameters.includes(p))))
        throw new Error(`${spec.id}: no endpoint advertises all requested parameters (${required.join(', ')}). ` +
          'For a model without temperature control, set its temperature to null in models.json.')
    }))
    const errors = checks.filter((c): c is PromiseRejectedResult => c.status === 'rejected')
    if (errors.length) throw new Error(errors.map(e => String(e.reason.message ?? e.reason)).join('\n'))
  }
}
export async function runSession(options: RunOptions) {
  const { runtime, config, model: spec, participant, trials, dryRun } = options
  const models = createModels()
  models.setProvider(spec.vertex ? googleVertexProvider() : openrouterProvider())
  const catalogModel = spec.vertex ? models.getModel('google-vertex', spec.id.slice(7)) : models.getModel('openrouter', spec.id)
  if (!catalogModel || !catalogModel.input.includes('image') || catalogModel.api !== (spec.vertex ? 'google-vertex' : 'openai-completions'))
    throw new Error(`${spec.id} is missing from the pinned Pi catalog or does not support the required image API. Update Pi explicitly.`)
  const model: Model<Api> = spec.endpoint ? { ...catalogModel, baseUrl: spec.endpoint.baseUrl,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } } : { ...catalogModel }
  if (model.thinkingLevelMap?.[config.thinkingLevel] === null) throw new Error(`${spec.id} does not support thinkingLevel=${config.thinkingLevel}.`)
  const fingerprint = runFingerprint(runtime)
  const hash = experimentHash(fingerprint, config, SYSTEM_PROMPT)
  const resume = options.resume
  if (resume && (!matchesResumeConfig(resume, fingerprint, config) || resume.model.id !== spec.id || resume.participant !== participant ||
    resume.dryRun !== dryRun || resume.trials !== trials || JSON.stringify(resume.model) !== JSON.stringify(spec)))
    throw new Error('Resume rejected: dataset, harness, config, model, participant, or trial count changed. Start a new run.')
  if (resume?.status === 'complete') throw new Error('This run is already complete.')
  if (!dryRun && !spec.vertex && !spec.endpoint && !process.env.OPENROUTER_API_KEY) throw new Error('Set OPENROUTER_API_KEY in ai-guess/.env or the environment first.')
  const runId = resume?.runId ?? `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`
  const directory = insideRoot(options.directory ?? path.join('results', dryRun ? 'dry-run' : 'live',
    spec.id.replaceAll('/', '__'), `participant-${participant}`, runId))
  const output = new RunOutput(directory); output.datasetId = runtime.DATA.datasetId
  const adapter = new AnnotatorAdapter(runtime, participant, trials, resume?.state, resume?.observationId)
  const cp: Checkpoint = resume ? structuredClone(resume) : {
    format: 'ai-guess/v1', runId, model: spec, participant, trials, dryRun, status: 'running',
    startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), fingerprint, experimentHash: hash,
    config, state: adapter.snapshot(), observationId: adapter.observationId,
    messages: [], requests: 0, trialTurns: 0, costUsd: 0, totalTokens: 0,
  }
  cp.config = config; cp.experimentHash = hash
  if (options.refreshStaleGuesses) cp.refreshStaleGuesses = true
  cp.status = 'running'; delete cp.error
  const apiKey = dryRun ? 'offline-mock-key' : spec.vertex ? 'gcp-vertex-credentials' : spec.endpoint ? 'local-no-auth' : process.env.OPENROUTER_API_KEY!
  const safeError = (s: string) => s.replaceAll(apiKey, '[REDACTED]').replace(/sk-or-[A-Za-z0-9_-]+/g, '[REDACTED]')
  let failure: string | undefined
  let interrupted = false
  let previousCount = adapter.session.doneCount
  const history = cp.messages.filter(m => m.role === 'assistant')
  let inputTokens = history.reduce((n, m) => n + m.usage.input + m.usage.cacheRead + m.usage.cacheWrite, 0)
  let outputTokens = history.reduce((n, m) => n + m.usage.output, 0)
  let reported = history.filter(m => m.usage.cost.totalFromProvider).length
  let estimated = history.filter(m => !m.usage.cost.totalFromProvider && m.usage.totalTokens > 0).length
  let toolCalls = history.reduce((n, m) => n + m.content.filter(c => c.type === 'toolCall').length, 0)
  const currentGuess = cp.state.current?.guesses?.at(-1)
  const priorRecord = cp.state.records.findLast(r => r.guesses.length > 0)
  const priorGuess = currentGuess ?? priorRecord?.guesses.at(-1)
  let lastGuess: RunProgress['lastGuess'] = priorGuess ? {
    answer: priorGuess.raw, trial: currentGuess ? cp.state.records.length + 1 : priorRecord!.index + 1,
    percent: priorGuess.percent, correct: priorGuess.correct,
  } : undefined
  const previousSource = cp.state.records.findLast(r => !('skipReason' in r))
  let lastSource: RunProgress['lastSource'] = previousSource ? {
    source: previousSource.judgedSource, trial: previousSource.index + 1, correct: previousSource.judgedCorrect,
  } : undefined
  let tool: RunProgress['tool']
  const notify = (kind: RunProgress['kind'], activity: string, error?: string) => {
    const snapshot: RunProgress = {
      kind, at: Date.now(), model: spec.id, participant, dryRun, directory,
      status: cp.status, activity: safeError(activity), observation: adapter.observation(),
      completed: adapter.session.doneCount, trials, requests: cp.requests, maxRequests: config.maxRequests,
      totalTokens: cp.totalTokens, inputTokens, outputTokens, costUsd: cp.costUsd,
      costKind: dryRun ? 'mock' : reported && estimated ? 'mixed' : reported ? 'reported' : 'estimated',
      maxCostUsd: config.maxCostUsd, toolCalls, lastSource, lastGuess: lastGuess ? { ...lastGuess, answer: safeError(lastGuess.answer) } : undefined,
      tool: tool ? { ...tool, answer: tool.answer === undefined ? undefined : safeError(tool.answer) } : undefined,
      error: error ? safeError(error) : undefined,
    }
    // A display error must not change scoring, history, or persistence.
    try { options.onProgress?.(snapshot) } catch { /* The observer is optional and read-only. */ }
  }
  let vertexMock: Awaited<ReturnType<typeof startVertexMock>> | undefined
  const transport = options.fetch ?? (dryRun && !spec.vertex ? mockOpenRouter(undefined, options.mockDelayMs) : undefined)
  const idleProvider = spec.vertex ? 'Vertex AI' : spec.endpoint ? 'Local endpoint' : undefined
  const idleTimeoutMs = spec.vertex ? config.vertexIdleTimeoutMs : config.localIdleTimeoutMs
  const timeoutMs = idleProvider ? idleTimeoutMs ?? 600_000 : config.timeoutMs
  const localGemma = spec.endpoint?.model === 'nvidia/gemma-4-31B-it-NVFP4'
  const truncatedThinking = (m?: AgentMessage) => localGemma && m?.role === 'assistant' &&
    m.stopReason === 'length' && m.content.length > 0 && m.content.every(part => part.type === 'thinking')
  const resumeTruncation = truncatedThinking(cp.messages.at(-1))
  let timeoutError: string | undefined
  let requestsAtTurnStart = cp.requests
  const agent = new Agent({
    initialState: { model, systemPrompt: SYSTEM_PROMPT, tools: adapter.tools(), thinkingLevel: config.thinkingLevel,
      ...(resume?.messages.length ? { messages: resume.messages.filter(m => m.role !== 'assistant' ||
        (m.stopReason !== 'error' && m.stopReason !== 'aborted')) } : {}) },
    toolExecution: 'sequential', sessionId: runId,
    streamFn: (m, context, streamOptions) => {
      const deadline = new AbortController()
      timeoutError = undefined
      const timer = setTimeout(() => {
        timeoutError = idleProvider ? `${idleProvider} sent no streaming update for ${timeoutMs / 1000}s.` :
          `Provider request exceeded ${timeoutMs / 1000}s.`
        deadline.abort()
      }, timeoutMs)
      const signal = streamOptions?.signal ? AbortSignal.any([streamOptions.signal, deadline.signal]) : deadline.signal
      try {
        const stream = models.streamSimple(m, context, {
          ...streamOptions, apiKey, fetch: transport,
          ...(spec.vertex ? { env: { GOOGLE_CLOUD_PROJECT: spec.vertex.project, GOOGLE_CLOUD_LOCATION: spec.vertex.location } } : { timeoutMs }),
          maxRetries: 0, signal,
          temperature: modelTemperature(config, spec), maxTokens: config.maxTokens,
          onPayload: async payload => {
            if (cp.requests >= config.maxRequests) throw new Error('Request limit reached. Increase maxRequests only in a new run.')
            if (cp.costUsd >= config.maxCostUsd) throw new Error('Cost limit reached. Increase maxCostUsd in your config and resume to continue.')
            if (cp.trialTurns >= config.maxTurnsPerTrial) throw new Error('Turn limit reached for the current trial.')
            const p = spec.vertex ? payload as Record<string, unknown> : configureOpenRouterPayload(payload, config, spec)
            if (spec.vertex) {
              const vertex = p as unknown as GenerateContentParameters
              vertex.config = { ...vertex.config, toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY } } }
            }
            cp.requests++
            const override = options.localOutputOverride
            if (spec.endpoint && override?.observationId === adapter.observationId) {
              output.event('checkpoint-output-limit', { request: cp.requests, observationId: adapter.observationId,
                previousMaxTokens: p.max_tokens, maxTokens: override.maxTokens })
              p.max_tokens = override.maxTokens
            }
            output.event('request', { number: cp.requests, payload: auditPayload(p) })
            // Commit the attempt count before HTTP; the state/transcript remain at the previous complete turn.
            await output.save(cp)
            notify('request', 'Waiting for model')
            return p
          },
          onProviderStreamEvent: event => {
            if (idleProvider) timer.refresh()
            if (event && typeof event === 'object' && 'provider' in event && typeof event.provider === 'string')
              output.event('provider', { provider: event.provider })
          },
        })
        void stream.result().then(() => clearTimeout(timer), () => clearTimeout(timer))
        return stream
      } catch (error) {
        clearTimeout(timer)
        throw error
      }
    },
    transformContext: async messages => latestImageOnly(localGemma ? messages.filter(m => !truncatedThinking(m)) : messages),
    beforeToolCall: async ({ assistantMessage }) => {
      if (assistantMessage.content.filter(c => c.type === 'toolCall').length !== 1)
        return { block: true, reason: 'Call exactly one tool per response. Inspect each returned image before acting.' }
      return undefined
    },
    afterToolCall: async ({ toolCall, isError, result }) => {
      if (cp.refreshStaleGuesses && isError && toolCall.name === 'submit_guess' &&
        result.content.some(p => p.type === 'text' && p.text.startsWith('Stale observation_id.'))) {
        return { isError: true, content: [...result.content, ...adapter.view().content] }
      }
    },
    finishTurn: ({ message }) => {
      if (message.stopReason === 'error' || message.stopReason === 'aborted') {
        failure = safeError(timeoutError ?? message.errorMessage ?? 'Provider request failed.'); return { action: 'end' }
      }
      if (message.stopReason === 'length') {
        failure = 'Model exhausted its output token limit.'; return { action: 'end' }
      }
      if (adapter.done) return { action: 'end' }
      if (!message.content.some(c => c.type === 'toolCall')) {
        failure = 'Model returned no tool call before finishing the session.'; return { action: 'end' }
      }
      return undefined
    },
  })
  agent.subscribe(async event => {
    if (event.type === 'message_update') {
      const delta = event.assistantMessageEvent
      if (delta.type === 'thinking_delta') notify('stream', 'Model is reasoning')
      if (delta.type === 'text_delta') notify('stream', 'Receiving response')
      if (delta.type === 'toolcall_delta' || delta.type === 'toolcall_start') {
        const call = delta.partial.content.findLast(p => p.type === 'toolCall')
        if (call?.type === 'toolCall') {
          tool = { name: call.name, answer: typeof call.arguments?.answer === 'string' ? call.arguments.answer : undefined,
            source: typeof call.arguments?.source === 'string' ? call.arguments.source : undefined }
          notify('stream', 'Receiving tool call')
        }
      }
    }
    if (event.type === 'tool_execution_start') {
      toolCalls++
      tool = { name: event.toolName, answer: typeof event.args?.answer === 'string' ? event.args.answer : undefined,
        source: typeof event.args?.source === 'string' ? event.args.source : undefined }
      if (event.toolName === 'observe' && typeof event.args?.observation_id === 'string') {
        tool.observedId = event.args.observation_id === adapter.observationId ? 'current' : 'stale'
      }
      notify('tool-start', 'Executing tool')
    }
    if (event.type === 'message_end' && event.message.role === 'assistant') {
      const m = event.message
      if (m.stopReason === 'error' || m.stopReason === 'aborted') failure = safeError(timeoutError ?? m.errorMessage ?? 'Provider request failed.')
      if (dryRun) m.usage.cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0, totalFromProvider: true }
      cp.totalTokens += m.usage.totalTokens; cp.costUsd += m.usage.cost.total
      inputTokens += m.usage.input + m.usage.cacheRead + m.usage.cacheWrite
      outputTokens += m.usage.output
      if (m.usage.cost.totalFromProvider) reported++
      else if (m.usage.totalTokens > 0) estimated++
      const record = structuredClone(m)
      if (record.errorMessage) record.errorMessage = safeError(record.errorMessage)
      output.event('assistant', record)
      notify('usage', 'Response received')
    }
    if (event.type === 'tool_execution_end') {
      for (const part of event.result.content) if (part.type === 'image') output.saveImage(part.data)
      output.event('tool', { name: event.toolName, isError: event.isError,
        result: event.result.content.map((p: TextContent | ImageContent) => p.type === 'image'
          ? { type: 'image', file: output.saveImage(p.data) } : p) })
      if (tool) tool = { ...tool, isError: event.isError }
      if (!event.isError && event.toolName === 'submit_guess') {
        const current = adapter.session.current
        const guess = current?.guesses?.at(-1)
        if (current && guess) lastGuess = { answer: guess.raw, percent: guess.percent, trial: current.index + 1, correct: guess.correct }
      }
      if (!event.isError && event.toolName === 'judge_source') {
        const record = adapter.session.state.records.at(-1)
        if (record) lastSource = { source: record.judgedSource, trial: record.index + 1, correct: record.judgedCorrect }
      }
      const error = event.isError ? event.result.content.filter((p: TextContent | ImageContent) => p.type === 'text')
        .map((p: TextContent) => p.text).join(' ').slice(0, 400) : undefined
      notify('tool-end', event.isError ? 'Tool rejected' : 'Tool complete', error)
    }
    if (event.type === 'turn_end') {
      if (adapter.session.doneCount !== previousCount) cp.trialTurns = 0
      else if (cp.requests > requestsAtTurnStart) cp.trialTurns++
      requestsAtTurnStart = cp.requests
      previousCount = adapter.session.doneCount
      cp.state = adapter.snapshot(); cp.observationId = adapter.observationId
      cp.messages = latestImageOnly(agent.state.messages)
      // Remove error/aborted responses so a subsequent resume can continue from the last valid context.
      cp.messages = cp.messages.filter(m => m.role !== 'assistant' || (m.stopReason !== 'error' && m.stopReason !== 'aborted'))
      await output.save(cp)
      if (!options.quiet && adapter.session.doneCount && cp.trialTurns === 0)
        console.log(`${spec.id} participant ${participant}: ${adapter.session.doneCount}/${trials} trials`)
    }
  })
  const interrupt = () => { interrupted = true; agent.abort() }
  const releaseLock = output.acquireLock()
  if (resume) {
    try {
      const saved = JSON.parse(readFileSync(path.join(directory, 'checkpoint.json'), 'utf8'))
      if (saved.updatedAt !== resume.updatedAt || saved.status !== resume.status)
        throw new Error('Checkpoint changed while queued. Run the continue command again.')
    } catch (error) { releaseLock(); throw error }
  }
  if (!options.signal) { process.once('SIGINT', interrupt); process.once('SIGTERM', interrupt) }
  options.signal?.addEventListener('abort', interrupt, { once: true })
  try {
    if (spec.vertex && dryRun) {
      vertexMock = await startVertexMock(options.mockDelayMs)
      model.baseUrl = vertexMock.url
      agent.state.model = model
    }
    notify('started', resume ? 'Resuming session' : 'Starting session')
    if (options.signal?.aborted) interrupt()
    if (interrupted) throw new Error('Stopped before the next request.')
    if (resume?.messages.length) {
      const last = agent.state.messages.at(-1)
      // Start another turn with the saved transcript. transformContext drops the
      // truncated thinking, leaving exactly the image/request the model failed on.
      if (cp.refreshStaleGuesses && last?.role === 'toolResult' && last.isError && last.toolName === 'submit_guess' &&
        last.content.some(p => p.type === 'text' && p.text.startsWith('Stale observation_id.')) &&
        !last.content.some(p => p.type === 'image')) {
        output.event('resume-stale-guess', { observationId: adapter.observationId })
        await agent.prompt({ role: 'user', content: adapter.view().content, timestamp: Date.now() })
      } else if (resumeTruncation) await agent.prompt([])
      else if (last?.role === 'toolResult' || last?.role === 'user') await agent.continue()
      else {
        const { content } = adapter.view()
        if (last?.role === 'assistant' && last.stopReason === 'stop' && !last.content.some(part => part.type === 'toolCall')) {
          content.push({ type: 'text', text: 'No tool call was received. The checkpoint is unchanged. Respond by calling exactly one available tool.' })
          output.event('resume-no-tool-call', { observationId: adapter.observationId, nextRequest: cp.requests + 1 })
        }
        await agent.prompt({ role: 'user', content, timestamp: Date.now() })
      }
    } else {
      const view = adapter.view()
      for (const p of view.content) if (p.type === 'image') output.saveImage(p.data)
      cp.messages = structuredClone(agent.state.messages)
      await output.save(cp)
      await agent.prompt({ role: 'user', content: view.content, timestamp: Date.now() })
    }
    if (failure) throw new Error(failure)
    if (!adapter.done) throw new Error('Agent stopped before completing the planned trials.')
    cp.status = 'complete'
  } catch (error) {
    cp.status = interrupted ? 'interrupted' : 'error'
    cp.error = safeError(error instanceof Error ? error.message : String(error))
    output.event(cp.status, { message: cp.error })
  } finally {
    if (!options.signal) { process.off('SIGINT', interrupt); process.off('SIGTERM', interrupt) }
    options.signal?.removeEventListener('abort', interrupt)
    try { await output.save(cp) } finally { vertexMock?.close(); releaseLock() }
    notify('finished', cp.status === 'complete' ? 'Session complete' : cp.status === 'interrupted' ? 'Stopped; checkpoint saved' : 'Session failed', cp.error)
  }
  return { checkpoint: cp, directory }
}
