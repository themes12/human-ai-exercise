import { doc, getDoc, runTransaction } from 'firebase/firestore/lite'
import { writable } from 'svelte/store'
import { db } from './firebase'
import { USERS } from './plan'
import type { TrialRecord, UserState } from './types'
import data from '../data/drawings.json'

type Entry = { revision: string; state: UserState | null }
const entries = new Map<number, Entry | null>()
const participant = (u: number) => doc(db, 'annotationDatasets', data.datasetId, 'participants', String(u))

async function readParticipant(u: number) {
  const ref = participant(u)
  const key = `annotate.${data.datasetId}.user.${u}`
  const snapshot = await getDoc(ref)
  if (snapshot.exists()) return [u, snapshot.data() as Entry] as const
  const raw = localStorage.getItem(key)
  if (!raw) return [u, null] as const
  const state: UserState = JSON.parse(raw)
  if (state.user !== u || !Array.isArray(state.records) || !state.planSignature)
    throw new Error(`Invalid legacy data for participant ${u}.`)
  const entry = await runTransaction(db, async tx => {
    const remote = await tx.get(ref)
    if (remote.exists()) return remote.data() as Entry
    const imported = { state, revision: crypto.randomUUID() }
    tx.set(ref, imported)
    return imported
  })
  return [u, entry] as const
}

export async function refreshParticipant(u: number) {
  const [, entry] = await readParticipant(u)
  entries.set(u, entry)
}

export async function isOrganizer(uid: string) {
  return (await getDoc(doc(db, 'annotationOrganizers', uid))).exists()
}

export async function refreshUsers() {
  const results = await Promise.all(USERS.map(readParticipant))
  for (const [u, entry] of results) entries.set(u, entry)
}

export const loadUser = (u: number) => structuredClone(entries.get(u)?.state ?? null)
export const syncStatus = writable<'ready' | 'saving' | 'failed' | 'conflict'>('ready')
export const syncError = writable('')
let pending: { user: number; entry: Entry; expected: string | undefined } | null = null
class Conflict extends Error {}

export async function retrySave() {
  const change = pending
  if (!change) return
  syncStatus.set('saving')
  try {
    const ref = participant(change.user)
    await runTransaction(db, async tx => {
      const snapshot = await tx.get(ref)
      const revision = snapshot.data()?.revision
      if (revision === change.entry.revision) return
      if (revision !== change.expected)
        throw new Conflict('Another session changed this participant. Reload to use the saved answers.')
      tx.set(ref, change.entry)
    })
    entries.set(change.user, change.entry)
    pending = null
    syncStatus.set('ready')
  } catch (error) {
    syncError.set(String(error))
    syncStatus.set(error instanceof Conflict ? 'conflict' : 'failed')
  }
}

function commit(user: number, state: UserState | null) {
  if (pending) throw new Error('A save is already in progress.')
  pending = { user, expected: entries.get(user)?.revision, entry: { revision: crypto.randomUUID(), state } }
  return retrySave()
}

export function saveUser(state: UserState) {
  state.updatedAt = new Date().toISOString()
  void commit(state.user, state)
}

// Keep the revision after reset so old browsers cannot re-import deleted answers.
export const resetUser = (u: number) => commit(u, null)

export const activeUserKey = `annotate.${data.datasetId}.activeParticipant`

export function getActiveUser(): number | null {
  const stored = localStorage.getItem(activeUserKey)
  if (stored !== null) return USERS.find(id => String(id) === stored) ?? null

  // Preserve a participant selected before browser-wide persistence was added.
  const legacy = USERS.find(id => id === history.state?.annotationParticipant) ?? null
  if (legacy !== null) setActiveUser(legacy)
  return legacy
}

export function setActiveUser(u: number | null) {
  // An explicit logged-out value also overrides older browser history entries.
  localStorage.setItem(activeUserKey, u === null ? '' : String(u))
}
// ---------- export ----------

const CSV_COLUMNS: (keyof TrialRecord)[] = [
  'user', 'index', 'drawingId', 'word', 'category', 'source', 'variant', 'occurrence',
  'answer', 'answerRaw', 'gaveUp', 'correct', 'answerStep', 'answerPercent', 'attempts', 'guesses',
  'judgedSource', 'judgedCorrect', 'answerMs', 'judgeMs', 'shownAt', 'answeredAt', 'judgedAt', 'stepTimes',
]

function csvCell(v: unknown): string {
  const s = Array.isArray(v) ? v.join(' ') : v == null ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** "10% cat; 20% car; 30% drive" */
function guessLog(r: TrialRecord): string {
  return (r.guesses ?? []).map((g) => `${g.percent}% ${g.answer}`).join('; ')
}

export function toCsv(records: TrialRecord[]): string {
  const lines = [['datasetId', ...CSV_COLUMNS].join(',')]
  for (const r of records) {
    lines.push(
      [csvCell(data.datasetId), ...CSV_COLUMNS.map((c) => csvCell(c === 'guesses' ? guessLog(r) : c === 'attempts' ? (r.attempts ?? 0) : r[c]))].join(','),
    )
  }
  // BOM so Excel opens Thai text correctly
  return '﻿' + lines.join('\r\n')
}

export function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function stamp(): string {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
}
