import data from '../data/drawings.json'
import type { Category, DataFile, Drawing, PlannedTrial, Source } from './types'

export const DATA = data as DataFile
export const USERS = [1, 2, 3, 4, 5] as const
export const STEPS = 10

const byId = new Map<string, Drawing>(DATA.drawings.map((d) => [d.id, d]))
export function getDrawing(id: string): Drawing {
  const d = byId.get(id)
  if (!d) throw new Error(`Unknown drawing ${id}`)
  return d
}

export const CATEGORY_LABEL: Record<Category, string> = {
  noun: 'Noun',
  verb: 'Verb',
  adjective: 'Adjective',
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * The trial sequence for one user. Deterministic, so it never needs storing.
 *
 * - User N sees drawing #N of every word, once from the human set and once from the AI set,
 *   so the 5 users see 5 different drawings of each word (60 trials per user).
 * - Block 1 shows all 30 words once; block 2 shows them again with the other source,
 *   in a new order. The second look at a word is therefore always in the second half.
 * - Exactly half the words show the human drawing first, half the AI drawing first.
 */
export function buildPlan(user: number): PlannedTrial[] {
  const rand = mulberry32(0x5eed0000 + user * 7919)
  const words = DATA.words.map((w) => w.word)
  const humanFirst = new Set(shuffle(words, rand).slice(0, words.length / 2))

  const block1 = shuffle(words, rand)
  let block2 = shuffle(words, rand)
  // never show the same word twice in a row across the block boundary
  if (block2[0] === block1[block1.length - 1]) block2 = [...block2.slice(1), block2[0]]

  const make = (word: string, occurrence: 1 | 2, index: number): PlannedTrial => {
    const first: Source = humanFirst.has(word) ? 'human' : 'ai'
    const source: Source = occurrence === 1 ? first : first === 'human' ? 'ai' : 'human'
    const d = getDrawing(`${source}/${word}/${user}`)
    return { index, drawingId: d.id, word, category: d.category, source, variant: d.variant, occurrence }
  }

  return [
    ...block1.map((w, i) => make(w, 1, i)),
    ...block2.map((w, i) => make(w, 2, block1.length + i)),
  ]
}

export function planSignature(plan: PlannedTrial[]): string {
  let h = 2166136261
  const s = plan.map((t) => t.drawingId).join('|')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}

/** Answers are English only; Thai characters usually mean the keyboard layout is still on Thai. */
export function hasThai(s: string): boolean {
  return /[฀-๿]/.test(s)
}

export function normalizeAnswer(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase()
}
