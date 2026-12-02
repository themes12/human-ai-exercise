import type { Stroke } from './types'

/**
 * Drawing progress is measured in ink length (distance travelled by the pen,
 * strokes in their recorded order), not in time or point count. Timing would
 * leak how the drawing was made, and point count differs between sources.
 */

type Pt = [number, number]
interface PStroke {
  pts: Pt[]
  cum: number[] // cumulative ink length at each point, measured from the start of the drawing
  start: number
  end: number
  dot: boolean
}
export interface Prepared {
  strokes: PStroke[]
  total: number
  minX: number
  minY: number
  w: number
  h: number
}

const DOT_LEN = 2 // a tap still counts as a little ink so it shows up in order

export function prepare(strokes: Stroke[]): Prepared {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const out: PStroke[] = []
  let run = 0
  for (const [xs, ys] of strokes) {
    const pts: Pt[] = xs.map((x, i) => [x, ys[i]])
    if (!pts.length) continue
    for (const [x, y] of pts) {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
    const start = run
    const cum = [run]
    for (let i = 1; i < pts.length; i++) {
      run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      cum.push(run)
    }
    const dot = run - start === 0
    if (dot) run += DOT_LEN
    out.push({ pts, cum, start, end: run, dot })
  }
  return { strokes: out, total: run, minX, minY, w: maxX - minX, h: maxY - minY }
}

export interface Style {
  size: number // logical canvas size (square)
  pad: number
  lineWidth: number
  color: string
}

export function drawPartial(ctx: CanvasRenderingContext2D, p: Prepared, fraction: number, s: Style) {
  ctx.clearRect(0, 0, s.size, s.size)
  if (!p.strokes.length || fraction <= 0) return
  const target = Math.min(1, fraction) * p.total
  const span = Math.max(p.w, p.h, 1)
  const k = (s.size - 2 * s.pad) / span
  const ox = (s.size - p.w * k) / 2 - p.minX * k
  const oy = (s.size - p.h * k) / 2 - p.minY * k
  const X = (x: number) => ox + x * k
  const Y = (y: number) => oy + y * k

  ctx.lineWidth = s.lineWidth
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = s.color
  ctx.fillStyle = s.color

  for (const st of p.strokes) {
    if (st.start >= target) break
    if (st.dot) {
      ctx.beginPath()
      ctx.arc(X(st.pts[0][0]), Y(st.pts[0][1]), s.lineWidth / 2, 0, Math.PI * 2)
      ctx.fill()
      continue
    }
    ctx.beginPath()
    ctx.moveTo(X(st.pts[0][0]), Y(st.pts[0][1]))
    for (let i = 1; i < st.pts.length; i++) {
      if (st.cum[i] <= target) {
        ctx.lineTo(X(st.pts[i][0]), Y(st.pts[i][1]))
      } else {
        const seg = st.cum[i] - st.cum[i - 1]
        const t = seg > 0 ? (target - st.cum[i - 1]) / seg : 0
        const [ax, ay] = st.pts[i - 1]
        const [bx, by] = st.pts[i]
        ctx.lineTo(X(ax + (bx - ax) * t), Y(ay + (by - ay) * t))
        break
      }
    }
    ctx.stroke()
  }
}
