export type Category = 'noun' | 'verb' | 'adjective'
export type Source = 'human' | 'ai'
export type Stroke = [number[], number[]]

export interface Drawing {
  id: string
  word: string
  category: Category
  source: Source
  variant: number
  origin: string
  strokeCount: number
  pointCount: number
  strokes: Stroke[]
}

export interface DataFile {
  format: string
  datasetId: string
  generatedAt: string
  normalization: string
  variants: number
  words: { word: string; category: Category }[]
  drawings: Drawing[]
}

/** One planned trial for a user. */
export interface PlannedTrial {
  index: number // 0-based position in this user's sequence
  drawingId: string
  word: string
  category: Category
  source: Source
  variant: number
  /** 1 = first time this user sees this word, 2 = second time */
  occurrence: 1 | 2
}

/** One guess. Participants get one guess per checkpoint (10% step); a wrong one opens the next checkpoint. */
export interface Guess {
  step: number // 1..10, checkpoint the guess was made at
  percent: number
  raw: string
  /** trimmed, whitespace-collapsed, lower-case */
  answer: string
  correct: boolean
  at: string
}

export type GuessResult = 'correct' | 'wrong' | 'wrong-final'

/** State of the trial the user is working on, persisted so a refresh does not reset it. */
export interface CurrentTrial {
  index: number
  step: number // 1..10, how many tenths are revealed
  shownAt: string
  stepTimes: string[] // ISO time each step became visible (stepTimes[0] = 10%)
  guesses?: Guess[] // every guess so far, in order
  /* The fields below are set once the guessing is over (right guess, wrong guess at 100%, or "don't know"). */
  answerRaw?: string
  answer?: string
  gaveUp?: boolean
  answerStep?: number
  answeredAt?: string
}

/** A finished trial. */
export interface TrialRecord {
  user: number
  index: number
  drawingId: string
  word: string
  category: Category
  source: Source
  variant: number
  occurrence: 1 | 2
  /** the last guess: the correct one when `correct`, otherwise the final wrong guess (empty after "don't know") */
  answerRaw: string
  /** trimmed, whitespace-collapsed, lower-case */
  answer: string
  gaveUp: boolean
  /** the word was guessed at some checkpoint */
  correct: boolean
  /** checkpoint (1..10) at which guessing ended: where it was guessed right, or 10 if never */
  answerStep: number
  answerPercent: number
  /** number of guesses made */
  attempts: number
  /** every guess, in order, with the checkpoint it was made at */
  guesses: Guess[]
  judgedSource: Source
  judgedCorrect: boolean
  shownAt: string
  stepTimes: string[]
  answeredAt: string
  judgedAt: string
  answerMs: number
  judgeMs: number
}

export interface UserState {
  version: 1
  user: number
  planSignature: string
  startedAt: string
  updatedAt: string
  records: TrialRecord[]
  retake?: { nextIndex: number; count: number }
  current: CurrentTrial | null
}
