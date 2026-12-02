import type { TrialRecord } from './types'

export type Observation = Pick<TrialRecord, 'word' | 'source' | 'correct' | 'answerPercent'> & {
  guesses?: { answer: string; correct: boolean }[]
  answer?: string
}

export function summarize(rows: Observation[]) {
  const hits = rows.filter(row => row.correct)
  const ink = hits.reduce((sum, row) => sum + row.answerPercent, 0)
  return {
    n: rows.length, hits: hits.length,
    wr: rows.length ? hits.length / rows.length : null,
    ink: hits.length ? ink / hits.length : null,
    ere: rows.length ? (100 * hits.length - ink) / (100 * rows.length) : null,
  }
}

export function wrongGuesses(rows: Observation[]) {
  const counts = new Map<string, { word: string; guess: string; n: number }>()
  for (const row of rows) {
    const guesses = row.guesses ?? [{ answer: row.answer ?? '', correct: row.correct }]
    for (const { answer, correct } of guesses) {
      if (correct || !answer) continue
      const key = JSON.stringify([row.word, answer])
      const pair = counts.get(key) ?? { word: row.word, guess: answer, n: 0 }
      pair.n++
      counts.set(key, pair)
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.word.localeCompare(b.word) || a.guess.localeCompare(b.guess))
}

export interface ModelRun { runId: string; model: string; records: Observation[] }

export function readRun(text: string, datasetId: string, words: Set<string>): ModelRun {
  const d = JSON.parse(text)
  if (d?.format !== 'ai-guess/v1' || d.datasetId !== datasetId || d.dryRun !== false ||
      d.status !== 'complete' || !Array.isArray(d.records) || !d.records.length ||
      typeof d.model !== 'string' || !d.model || typeof d.runId !== 'string' || !d.runId)
    throw new Error('Select a completed live results.json for this dataset.')
  for (const row of d.records) {
    if (!row || !words.has(row.word) || !['human', 'ai'].includes(row.source) ||
        typeof row.correct !== 'boolean' || !Number.isInteger(row.answerPercent) ||
        row.answerPercent < 10 || row.answerPercent > 100 || row.answerPercent % 10 ||
        (row.answer !== undefined && typeof row.answer !== 'string') ||
        (row.guesses !== undefined && (!Array.isArray(row.guesses) ||
          !row.guesses.every((g: unknown) =>
            typeof g === 'object' && g !== null && 'answer' in g && typeof g.answer === 'string' &&
            'correct' in g && typeof g.correct === 'boolean'))))
      throw new Error('Invalid trial in the results file.')
  }
  return { runId: d.runId, model: d.model, records: d.records }
}

