import { randomUUID } from 'node:crypto'
import type { AgentTool, AgentToolResult } from '@earendil-works/pi-agent-core'
import type { UserState } from '../../annotate-app/src/lib/types'
import type { AnnotatorRuntime, HeadlessSession } from './annotator'

export const SYSTEM_PROMPT = `You are a participant in a drawing recognition experiment.
Look at the supplied image and guess the English word it depicts. Word type is provided.
Each drawing starts at 10% of its ink and can grow in steps of 10% to 100%.
You get one guess at each checkpoint. A wrong guess reveals the next 10% automatically.
You may use show_more instead of guessing. You may give_up only at 100%.
After guessing ends, view the full drawing and choose whether a person or an AI drew it.
Judging moves directly to the next drawing. You cannot go back.
Use only the provided tools. Make exactly one tool call per response, using the latest observation_id.
Always inspect the newly supplied image before your next action. Do not batch actions.
The tools never reveal the answer key, whether a final guess was correct, or the true source.
Do not expect spelling corrections, plurals, or synonyms to be accepted: matching ignores only case and whitespace.
Your earlier guesses and actions remain in context; only the latest image remains attached.
Continue until the observation says finished. Do not ask the experiment organizer for help.`

export interface Observation {
  observation_id: string
  phase: 'guess' | 'judge' | 'finished'
  trial: number
  total_trials: number
  category?: string
  percent?: number
  available_actions: string[]
}
export class AnnotatorAdapter {
  readonly session: HeadlessSession
  readonly limit: number
  #id: string
  #cache?: AgentToolResult
  constructor(readonly runtime: AnnotatorRuntime, participant: number, limit = 60,
    state?: UserState, observationId?: string) {
    if (!Number.isInteger(participant) || participant < 1 || participant > 5) throw new Error('Participant must be 1–5.')
    if (!Number.isInteger(limit) || limit < 1 || limit > 60) throw new Error('Trials must be 1–60.')
    this.session = runtime.createSession(participant, state)
    this.limit = limit
    this.#id = observationId ?? randomUUID()
  }
  get done() { return this.session.finished || this.session.doneCount >= this.limit }
  get observationId() { return this.#id }
  snapshot(): UserState { return structuredClone(this.session.state) }
  observation(): Observation {
    const base = { observation_id: this.#id, trial: this.session.doneCount + (this.done ? 0 : 1), total_trials: this.limit }
    if (this.done) return { ...base, phase: 'finished', available_actions: [] }
    const c = this.session.current!
    const judging = c.answer !== undefined
    return { ...base, phase: judging ? 'judge' : 'guess', category: this.session.trial!.category,
      percent: judging ? 100 : c.step * 10,
      available_actions: judging ? ['judge_source'] : [
        'submit_guess', ...(c.step < 10 ? ['show_more'] : ['give_up']),
      ] }
  }
  view(): AgentToolResult {
    if (this.#cache) return structuredClone(this.#cache)
    const obs = this.observation()
    const content: AgentToolResult['content'] = [{ type: 'text', text: JSON.stringify(obs) }]
    if (!this.done) content.push({ type: 'image', mimeType: 'image/png',
      data: this.runtime.render(this.session.drawing!, obs.percent! / 100).toString('base64') })
    this.#cache = { content, details: {} }
    return structuredClone(this.#cache)
  }
  act(name: string, args: Record<string, unknown>): AgentToolResult {
    const obs = this.observation()
    if (name === 'observe') {
      if (Object.keys(args).some(key => key !== 'observation_id')) throw new Error('Unexpected tool argument.')
      // Reading always returns the current view, even when the caller last saw an older ID.
      if ('observation_id' in args && typeof args.observation_id !== 'string') throw new Error('Expected a string observation_id.')
      return this.view()
    }
    if (!obs.available_actions.includes(name)) throw new Error('Action unavailable in the current phase.')
    if (args.observation_id !== this.#id) throw new Error('Stale observation_id. Inspect the latest image before acting.')
    const expected = name === 'submit_guess' ? ['observation_id', 'answer'] :
      name === 'judge_source' ? ['observation_id', 'source'] : ['observation_id']
    if (Object.keys(args).some(k => !expected.includes(k))) throw new Error('Unexpected tool argument.')
    switch (name) {
      case 'submit_guess':
        if (typeof args.answer !== 'string' || !args.answer.trim() || /[฀-๿]/.test(args.answer))
          throw new Error('Enter a nonempty English guess.')
        if (this.session.submitAnswer(args.answer) === null) throw new Error('Guess unavailable.')
        break
      case 'show_more': this.session.reveal(); break
      case 'give_up': this.session.giveUp(); break
      case 'judge_source':
        if (args.source !== 'human' && args.source !== 'ai') throw new Error('Choose human or ai.')
        this.session.judge(args.source); break
    }
    this.#id = randomUUID(); this.#cache = undefined
    return this.view()
  }
  tools(): AgentTool<any>[] {
    const definitions = [
      ['observe', 'Look at the current drawing and available actions. Does not reveal more ink.', {}],
      ['submit_guess', 'Guess the English word once at this checkpoint. A wrong guess automatically reveals 10% more.',
        { answer: { type: 'string', minLength: 1 } }],
      ['show_more', 'Reveal the next 10% without guessing. Available below 100% only.', {}],
      ['give_up', 'End guessing without an answer. Available at 100% only.', {}],
      ['judge_source', 'After guessing ends, judge the full drawing as human or ai. Advances to the next trial.',
        { source: { type: 'string', enum: ['human', 'ai'] } }],
    ] as const
    return definitions.map(([name, description, extra]) => ({
      name, label: name, description, executionMode: 'sequential',
      parameters: { type: 'object', additionalProperties: false,
        properties: { observation_id: { type: 'string' }, ...extra },
        required: name === 'observe' ? [] : ['observation_id', ...Object.keys(extra)] },
      execute: async (_id: string, args: Record<string, unknown>) => this.act(name, args),
    }))
  }
}
