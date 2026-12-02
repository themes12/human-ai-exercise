import { build, transform } from 'esbuild'
import { compileModule } from 'svelte/compiler'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import type { CurrentTrial, DataFile, Drawing, GuessResult, PlannedTrial, Source, UserState } from '../../annotate-app/src/lib/types'

export const ROOT = fileURLToPath(new URL('..', import.meta.url))
const APP = path.resolve(ROOT, '../annotate-app')
export const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
export interface HeadlessSession {
  user: number; state: UserState; plan: PlannedTrial[]; current: CurrentTrial | null
  trial: PlannedTrial | null; drawing: Drawing | null; finished: boolean; doneCount: number
  reveal(): void; submitAnswer(answer: string): GuessResult | null; giveUp(): void
  judge(source: Source): void
}
export interface AnnotatorRuntime {
  createSession(user: number, state?: UserState): HeadlessSession
  DATA: DataFile
  render(drawing: Drawing, fraction: number): Buffer
  fingerprint: string
  style: { size: number; pad: number; lineWidth: number; color: string }
}

let loading: Promise<AnnotatorRuntime> | undefined
export function loadAnnotator(): Promise<AnnotatorRuntime> {
  return loading ??= compileAnnotator().catch(error => { loading = undefined; throw error })
}
async function compileAnnotator(): Promise<AnnotatorRuntime> {
  const names = ['lib/session.svelte.ts', 'lib/plan.ts', 'lib/types.ts', 'lib/render.ts',
    'lib/DrawingCanvas.svelte', 'data/drawings.json', 'app.css']
  const files = await Promise.all(names.map(n => readFile(path.join(APP, 'src', n), 'utf8')))
  const headlessSources = await Promise.all(['annotator-entry.ts', 'annotator-storage.ts'].map(n => readFile(path.join(ROOT, 'src', n), 'utf8')))
  const fingerprint = sha256([...files, ...headlessSources].join('\n'))
  // Separate processes must not truncate a module while another is importing it.
  const output = path.join(ROOT, '.generated', `annotator-${fingerprint}-${randomUUID()}.mjs`)
  await mkdir(path.dirname(output), { recursive: true })
  const bundle = await build({
    entryPoints: [path.join(ROOT, 'src/annotator-entry.ts')], outfile: output,
    bundle: true, write: false, platform: 'node', format: 'esm', logLevel: 'silent',
    plugins: [{ name: 'headless-annotator', setup(b) {
      b.onResolve({ filter: /^\.\/storage$/ }, args => args.importer.endsWith('session.svelte.ts')
        ? { path: path.join(ROOT, 'src/annotator-storage.ts') } : undefined)
      b.onLoad({ filter: /\.svelte\.ts$/ }, async args => {
        const source = await readFile(args.path, 'utf8')
        const js = await transform(source, { loader: 'ts', target: 'es2023' })
        return { contents: compileModule(js.code, { generate: 'server', filename: args.path }).js.code,
          loader: 'js', resolveDir: path.dirname(args.path) }
      })
    }}],
  })
  await writeFile(output, bundle.outputFiles[0].contents)
  const mod = await import(pathToFileURL(output).href)
  const canvasSource = files[4], css = files[6]
  function number(pattern: RegExp) {
    const m = canvasSource.match(pattern)
    if (!m) throw new Error('Annotator canvas style changed; update the adapter before running.')
    return Number(m[1])
  }
  const color = css.match(/--ink:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1]
  if (!color) throw new Error('Cannot read Annotator ink color.')
  const style = { size: number(/const SIZE = (\d+)/), pad: number(/pad: ([\d.]+)/),
    lineWidth: number(/lineWidth: ([\d.]+)/), color }
  return {
    ...mod, fingerprint, style,
    render(drawing: Drawing, fraction: number) {
      const canvas = createCanvas(style.size, style.size)
      const ctx = canvas.getContext('2d')
      mod.drawPartial(ctx, mod.prepare(drawing.strokes), fraction, style)
      // drawPartial clears to transparency; the human canvas has a white CSS background.
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, style.size, style.size)
      return canvas.toBuffer('image/png')
    },
  }
}
