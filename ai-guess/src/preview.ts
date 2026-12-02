import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { loadAnnotator, ROOT } from './annotator'
import { AnnotatorAdapter } from './adapter'

const runtime = await loadAnnotator()
const adapter = new AnnotatorAdapter(runtime, 1)
const canvas = createCanvas(1200, 440)
const ctx = canvas.getContext('2d')
ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1200, 440)
for (const [i, percent] of [10, 50, 100].entries()) {
  ctx.drawImage(await loadImage(runtime.render(adapter.session.drawing!, percent / 100)), i * 400, 40)
  ctx.fillStyle = '#111827'; ctx.font = '20px sans-serif'; ctx.fillText(`${percent}%`, i * 400 + 170, 28)
}
const dir = path.join(ROOT, 'previews')
await mkdir(dir, { recursive: true })
const file = path.join(dir, 'checkpoints.png')
await writeFile(file, canvas.toBuffer('image/png'))
console.log(file)
