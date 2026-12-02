// Builds src/data/drawings.json from the two export folders.
//
//   node scripts/build-data.mjs [--no-simplify] [--epsilon 2]
//
// Sources (relative to the project root, one level above this app):
//   AI    exports/quickdraw-v2-with-dragon/manifest.json (variant = page N)
//   Human exports/CrossDraw_human/{Adjectives,Verbs}/<N>/<word><k>.json  (variant = folder N)
//         exports/CrossDraw_human/Nouns/full_simplified_<word>.ndjson     (5 recognized drawings picked with a fixed seed)
//
// Every drawing goes through the same normalization so human and AI drawings
// cannot be told apart by how they are stored: translate to top-left, scale the
// longer side to 255, then Ramer–Douglas–Peucker with epsilon 2 (the same
// simplification Google QuickDraw applied to its "simplified" dataset).

import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')
const exportsRoot = path.resolve(appRoot, '..', 'exports')
const datasetId = 'quickdraw-v2-with-dragon'
const aiRoot = path.join(exportsRoot, datasetId)
const humanRoot = path.join(exportsRoot, 'CrossDraw_human')
const outFile = path.join(appRoot, 'src', 'data', 'drawings.json')

const args = process.argv.slice(2)
const simplify = !args.includes('--no-simplify')
const epsIdx = args.indexOf('--epsilon')
const epsilon = epsIdx >= 0 ? Number(args[epsIdx + 1]) : 2
const VARIANTS = 5
const NOUN_SCAN_LIMIT = 5000 // only look at the first N lines of each 100 MB ndjson

const CATEGORY_DIRS = { Nouns: 'noun', Verbs: 'verb', Adjectives: 'adjective' }

// ---------- helpers ----------

function hashString(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** strokes: [[xs[], ys[], (ts[])?], ...] -> [[xs[], ys[]], ...] normalized to 0..255 */
function normalize(strokes) {
  const clean = strokes
    .map((s) => [s[0].map(Number), s[1].map(Number)])
    .filter((s) => s[0].length > 0 && s[0].length === s[1].length)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const [xs, ys] of clean) {
    for (const x of xs) { if (x < minX) minX = x; if (x > maxX) maxX = x }
    for (const y of ys) { if (y < minY) minY = y; if (y > maxY) maxY = y }
  }
  const span = Math.max(maxX - minX, maxY - minY) || 1
  const k = 255 / span
  return clean.map(([xs, ys]) => [xs.map((x) => (x - minX) * k), ys.map((y) => (y - minY) * k)])
}

function perpDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1])
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

function rdp(points, eps) {
  if (points.length < 3) return points
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [s, e] = stack.pop()
    let maxD = 0, idx = -1
    for (let i = s + 1; i < e; i++) {
      const d = perpDist(points[i], points[s], points[e])
      if (d > maxD) { maxD = d; idx = i }
    }
    if (maxD > eps && idx > 0) {
      keep[idx] = 1
      stack.push([s, idx], [idx, e])
    }
  }
  return points.filter((_, i) => keep[i])
}

function finish(strokes) {
  const norm = normalize(strokes)
  return norm.map(([xs, ys]) => {
    let pts = xs.map((x, i) => [x, ys[i]])
    if (simplify) pts = rdp(pts, epsilon)
    return [pts.map((p) => Math.round(p[0])), pts.map((p) => Math.round(p[1]))]
  })
}

function countPoints(strokes) {
  return strokes.reduce((n, s) => n + s[0].length, 0)
}

// ---------- human ----------

const words = [] // { word, category }
const drawings = []

function addDrawing(d) {
  const strokes = finish(d.strokes)
  drawings.push({
    id: `${d.source}/${d.word}/${d.variant}`,
    word: d.word,
    category: d.category,
    source: d.source,
    variant: d.variant,
    origin: d.origin,
    strokeCount: strokes.length,
    pointCount: countPoints(strokes),
    strokes,
  })
}

for (const [dir, category] of Object.entries(CATEGORY_DIRS)) {
  const catPath = path.join(humanRoot, dir)
  if (dir === 'Nouns') {
    const files = fs.readdirSync(catPath).filter((f) => f.endsWith('.ndjson')).sort()
    for (const f of files) {
      const word = f.replace(/^full_simplified_/, '').replace(/\.ndjson$/, '').toLowerCase()
      words.push({ word, category })
      const pool = []
      const rl = readline.createInterface({ input: fs.createReadStream(path.join(catPath, f)), crlfDelay: Infinity })
      let n = 0
      for await (const line of rl) {
        if (++n > NOUN_SCAN_LIMIT) break
        if (!line.trim()) continue
        const rec = JSON.parse(line)
        if (rec.recognized === true && Array.isArray(rec.drawing) && rec.drawing.length >= 2) {
          pool.push({ key_id: rec.key_id, countrycode: rec.countrycode, drawing: rec.drawing })
        }
      }
      rl.close()
      // seeded Fisher–Yates so the picked drawings are stable across rebuilds
      const rand = mulberry32(hashString(`noun:${word}`))
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1))
        ;[pool[i], pool[j]] = [pool[j], pool[i]]
      }
      if (pool.length < VARIANTS) throw new Error(`Not enough recognized drawings for ${word}`)
      pool.slice(0, VARIANTS).forEach((rec, i) =>
        addDrawing({
          word, category, source: 'human', variant: i + 1,
          origin: `CrossDraw_human/Nouns/${f}#key_id=${rec.key_id}`,
          strokes: rec.drawing,
        }),
      )
    }
  } else {
    const seen = new Set()
    for (let v = 1; v <= VARIANTS; v++) {
      const vPath = path.join(catPath, String(v))
      for (const f of fs.readdirSync(vPath).filter((x) => x.endsWith('.json')).sort()) {
        // file names are <word><n>.json; the folder number is the variant (one file is misnumbered, e.g. 1/sad2.json)
        const word = f.replace(/\d*\.json$/, '').toLowerCase()
        if (!seen.has(word)) { seen.add(word); words.push({ word, category }) }
        addDrawing({
          word, category, source: 'human', variant: v,
          origin: `CrossDraw_human/${dir}/${v}/${f}`,
          strokes: JSON.parse(fs.readFileSync(path.join(vPath, f), 'utf8')),
        })
      }
    }
  }
}

// ---------- AI ----------

const categoryOf = new Map(words.map((w) => [w.word, w.category]))
const aiManifest = JSON.parse(fs.readFileSync(path.join(aiRoot, 'manifest.json'), 'utf8'))
for (const board of aiManifest.boards) {
  const word = board.name.replace(/ v2$/, '').toLowerCase()
  const category = categoryOf.get(word)
  if (!category) throw new Error(`AI word "${board.name}" has no human counterpart`)
  for (const page of board.pages) {
    const doc = JSON.parse(fs.readFileSync(path.join(aiRoot, page.strokes), 'utf8'))
    const variant = doc.page?.number ?? Number(path.basename(page.strokes).slice(0, 2))
    addDrawing({
      word, category, source: 'ai', variant,
      origin: `${datasetId}/${page.strokes}`,
      strokes: doc.drawing,
    })
  }
}

// ---------- validate + write ----------

const problems = []
for (const { word } of words) {
  for (const source of ['human', 'ai']) {
    for (let v = 1; v <= VARIANTS; v++) {
      const n = drawings.filter((d) => d.word === word && d.source === source && d.variant === v).length
      if (n !== 1) problems.push(`${source}/${word}/${v}: found ${n}`)
    }
  }
}
if (problems.length) {
  console.error('Data problems:\n  ' + problems.join('\n  '))
  process.exit(1)
}

words.sort((a, b) => a.word.localeCompare(b.word))
drawings.sort((a, b) => a.id.localeCompare(b.id))

fs.mkdirSync(path.dirname(outFile), { recursive: true })
fs.writeFileSync(
  outFile,
  JSON.stringify({
    format: 'annotate.drawings.v1',
    datasetId,
    generatedAt: new Date().toISOString(),
    normalization: simplify
      ? `top-left, longer side scaled to 255, RDP epsilon ${epsilon}, rounded`
      : 'top-left, longer side scaled to 255, rounded (no simplification)',
    variants: VARIANTS,
    words,
    drawings,
  }),
)

const avg = (src) => {
  const ds = drawings.filter((d) => d.source === src)
  return (ds.reduce((n, d) => n + d.pointCount, 0) / ds.length).toFixed(1)
}
console.log(`Wrote ${path.relative(appRoot, outFile)}: ${words.length} words, ${drawings.length} drawings`)
console.log(`  avg points per drawing — human: ${avg('human')}, ai: ${avg('ai')}`)
console.log(`  size: ${(fs.statSync(outFile).size / 1024).toFixed(0)} KB`)
