<script lang="ts">
  import { onMount } from 'svelte'
  import { drawPartial, prepare, type Style } from './render'
  import type { Stroke } from './types'

  interface Props {
    /** changes whenever a different drawing is shown */
    drawingKey: string
    strokes: Stroke[]
    /** 0..1 share of ink to show */
    fraction: number
  }
  let { drawingKey, strokes, fraction }: Props = $props()

  const SIZE = 400
  const MS_PER_TENTH = 380
  const MAX_MS = 1400

  let canvas: HTMLCanvasElement
  let ctx = $state.raw<CanvasRenderingContext2D | null>(null)
  let shown = 0
  let raf = 0
  let lastKey = ''
  let color = '#1d1d1f'

  const prepared = $derived(prepare(strokes))

  function style(): Style {
    return { size: SIZE, pad: 28, lineWidth: 4.5, color }
  }

  function paint(f: number) {
    if (!ctx) return
    shown = f
    drawPartial(ctx, prepared, f, style())
  }

  function animateTo(target: number) {
    cancelAnimationFrame(raf)
    const from = shown
    const delta = target - from
    if (delta <= 0) {
      paint(target)
      return
    }
    const duration = Math.min(MAX_MS, (delta / 0.1) * MS_PER_TENTH)
    const t0 = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / duration)
      paint(from + delta * t) // linear: constant pen speed, no hint about how it was drawn
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
  }

  onMount(() => {
    const dpr = Math.max(1, window.devicePixelRatio || 1)
    canvas.width = SIZE * dpr
    canvas.height = SIZE * dpr
    ctx = canvas.getContext('2d')
    ctx?.scale(dpr, dpr)
    color = getComputedStyle(canvas).getPropertyValue('--ink').trim() || color
    return () => cancelAnimationFrame(raf)
  })

  $effect(() => {
    // re-run on drawing or fraction change
    const key = drawingKey
    const target = fraction
    void prepared
    if (!ctx) return
    if (key !== lastKey) {
      lastKey = key
      cancelAnimationFrame(raf)
      paint(0)
    }
    animateTo(target)
  })
</script>

<canvas bind:this={canvas} class="drawing" aria-label="Drawing"></canvas>

<style>
  /* square, as tall as its frame; the frame supplies the paper and the border */
  .drawing {
    display: block;
    height: 100%;
    width: auto;
    max-width: 100%;
    aspect-ratio: 1;
    background: #fff;
  }
</style>
