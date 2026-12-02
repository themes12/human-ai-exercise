import { buildPlan, getDrawing, hasThai, normalizeAnswer, planSignature, STEPS } from './plan'
import { loadUser, saveUser } from './storage'
import type { CurrentTrial, Drawing, GuessResult, PlannedTrial, Source, TrialRecord, UserState } from './types'

const now = () => new Date().toISOString()

export class Session {
  readonly user: number
  readonly plan: PlannedTrial[]
  readonly planMismatch: boolean
  state = $state<UserState>() as UserState

  private readonly practiceDrawing?: Drawing

  constructor(user: number, practiceDrawing?: Drawing) {
    this.user = user
    this.practiceDrawing = practiceDrawing
    this.plan = practiceDrawing ? [{
      index: 0, drawingId: practiceDrawing.id, word: practiceDrawing.word,
      category: practiceDrawing.category, source: practiceDrawing.source,
      variant: practiceDrawing.variant, occurrence: 1,
    }] : buildPlan(user)
    const sig = planSignature(this.plan)
    const stored = practiceDrawing ? null : loadUser(user)
    this.planMismatch = !!stored && stored.planSignature !== sig
    this.state = stored ?? {
      version: 1,
      user,
      planSignature: sig,
      startedAt: now(),
      updatedAt: now(),
      records: [],
      current: null,
    }
    this.ensureCurrent()
  }

  get total() {
    return this.state.retake?.count ?? this.plan.length
  }
  get doneCount() {
    return this.state.retake?.nextIndex ?? this.state.records.length
  }
  get finished() {
    return this.doneCount >= this.total
  }
  get current(): CurrentTrial | null {
    return this.state.current
  }
  get trial(): PlannedTrial | null {
    const c = this.state.current
    return c ? this.plan[c.index] : null
  }
  get drawing() {
    const t = this.trial
    return t ? (this.practiceDrawing ?? getDrawing(t.drawingId)) : null
  }

  private persist() {
    if (this.practiceDrawing) return
    saveUser($state.snapshot(this.state) as UserState)
  }

  /** Make sure there is an in-progress trial for the next unanswered index. */
  private ensureCurrent(save = true) {
    const next = this.doneCount
    if (this.finished) {
      if (this.state.current) {
        this.state.current = null
        if (save) this.persist()
      }
      return
    }
    if (!this.state.current || this.state.current.index !== next) {
      const t = now()
      this.state.current = { index: next, step: 1, shownAt: t, stepTimes: [t] }
      if (save) this.persist()
    }
  }

  reveal() {
    const c = this.state.current
    if (!c || c.answer !== undefined || c.step >= STEPS) return
    c.step += 1
    c.stepTimes.push(now())
    this.persist()
  }

  /**
   * One guess per checkpoint. A right guess ends the guessing; a wrong one opens the next
   * checkpoint (+10%), except at 100%, where there is no next checkpoint and guessing ends.
   */
  submitAnswer(raw: string): GuessResult | null {
    const c = this.state.current
    const t = this.trial
    if (!c || !t || c.answer !== undefined) return null
    const answer = normalizeAnswer(raw)
    if (!answer || hasThai(answer)) return null
    const at = now()
    const correct = answer === t.word.toLowerCase()
    if (!c.guesses) c.guesses = []
    c.guesses.push({ step: c.step, percent: c.step * 10, raw: raw.trim(), answer, correct, at })

    if (correct || c.step >= STEPS) {
      c.answerRaw = raw.trim()
      c.answer = answer
      c.gaveUp = false
      c.answerStep = c.step
      c.answeredAt = at
      this.persist()
      return correct ? 'correct' : 'wrong-final'
    }

    c.step += 1
    c.stepTimes.push(at)
    this.persist()
    return 'wrong'
  }

  giveUp() {
    const c = this.state.current
    if (!c || c.answer !== undefined || c.step < STEPS) return
    c.answerRaw = ''
    c.answer = ''
    c.gaveUp = true
    c.answerStep = c.step
    c.answeredAt = now()
    this.persist()
  }

  /** `at` is when the participant clicked; the UI holds the confirmation briefly before calling this. */
  judge(judgedSource: Source, at: string = now()) {
    const c = this.state.current
    const t = this.trial
    if (!c || !t || c.answer === undefined || !c.answeredAt) return
    const judgedAt = at
    const rec: TrialRecord = {
      user: this.user,
      index: t.index,
      drawingId: t.drawingId,
      word: t.word,
      category: t.category,
      source: t.source,
      variant: t.variant,
      occurrence: t.occurrence,
      answerRaw: c.answerRaw ?? '',
      answer: c.answer,
      gaveUp: !!c.gaveUp,
      correct: !c.gaveUp && c.answer === t.word.toLowerCase(),
      answerStep: c.answerStep ?? c.step,
      answerPercent: (c.answerStep ?? c.step) * 10,
      attempts: c.guesses?.length ?? 0,
      guesses: (c.guesses ?? []).map((g) => ({ ...g })),
      judgedSource,
      judgedCorrect: judgedSource === t.source,
      shownAt: c.shownAt,
      stepTimes: [...c.stepTimes],
      answeredAt: c.answeredAt,
      judgedAt,
      answerMs: Date.parse(c.answeredAt) - Date.parse(c.shownAt),
      judgeMs: Date.parse(judgedAt) - Date.parse(c.answeredAt),
    }
    const retake = this.state.retake
    if (retake) {
      this.state.records[t.index] = rec
      retake.nextIndex++
      if (retake.nextIndex === retake.count) delete this.state.retake
    } else {
      this.state.records.push(rec)
    }
    this.state.current = null
    this.ensureCurrent(false)
    this.persist()
  }
}
