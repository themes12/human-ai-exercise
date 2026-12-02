import { Box } from "tldraw";
import type { Editor, TLDrawShape, TLShapeId } from "tldraw";
import { getStrokeDocument } from "./stroke-data";
import {
  buildReplayTimeline,
  GIF_END_HOLD_MS,
  GIF_FRAME_MS,
  strokeProgress,
  visibleStrokePoints,
} from "./gif-timeline";
import type { EncoderRequest, EncoderResponse } from "./gif-encoder.worker";

type ExportOptions = {
  signal: AbortSignal;
  onProgress: (percent: number) => void;
};

export class GifExportError extends Error {}

async function loadSvg(
  svg: string,
  signal: AbortSignal,
): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image();
      const cleanup = () => signal.removeEventListener("abort", abort);
      const abort = () => {
        image.src = "";
        cleanup();
        reject(new DOMException("Cancelled", "AbortError"));
      };
      image.onload = () => {
        cleanup();
        resolve(image);
      };
      image.onerror = () => {
        cleanup();
        reject(new Error("Could not render a stroke."));
      };
      signal.addEventListener("abort", abort, { once: true });
      signal.throwIfAborted();
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Replay surviving freehand strokes without modifying the editor or its history. */
export async function exportDrawingGif(
  editor: Editor,
  { signal, onProgress }: ExportOptions,
) {
  const data = getStrokeDocument(editor, "GIF replay");
  if (!data.strokes.length)
    throw new GifExportError("Draw a pen stroke first, then export a GIF.");
  const timeline = buildReplayTimeline(data.strokes);
  const strokeByShape = new Map(
    data.strokes.flatMap((stroke, index) =>
      stroke.shapeIds.map((id) => [id, index] as const),
    ),
  );
  const shapes = editor
    .getCurrentPageShapesSorted()
    .filter(
      (shape): shape is TLDrawShape =>
        shape.type === "draw" && strokeByShape.has(shape.id),
    );
  // This generous width controls only the reveal mask, never the exported ink.
  const maskWidthFor = (shape: TLDrawShape) =>
    Math.max(
      8,
      editor.getCurrentTheme().strokeWidth *
        { s: 1, m: 1.75, l: 2.5, xl: 5 }[shape.props.size] *
        3 *
        shape.props.scale *
        Math.max(Math.abs(shape.props.scaleX), Math.abs(shape.props.scaleY)) +
        4,
    );
  const bounds = Box.Common(
    shapes.map((shape) =>
      editor
        .getShapePageBounds(shape)!
        .clone()
        .expandBy(Math.max(32, maskWidthFor(shape))),
    ),
  );
  const scale = Math.min(1, 512 / Math.max(bounds.w, bounds.h));
  const width = Math.max(1, Math.ceil(bounds.w * scale));
  const height = Math.max(1, Math.ceil(bounds.h * scale));
  const canvas = document.createElement("canvas");
  const overlay = document.createElement("canvas");
  canvas.width = overlay.width = width;
  canvas.height = overlay.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const maskContext = overlay.getContext("2d");
  if (!context || !maskContext)
    throw new Error("Canvas rendering is unavailable.");

  const layers: {
    image: HTMLImageElement;
    x: number;
    y: number;
    w: number;
    h: number;
    stroke: number;
    maskWidth: number;
  }[] = [];
  let worker: Worker | undefined;
  try {
    for (const [index, shape] of shapes.entries()) {
      signal.throwIfAborted();
      const maskWidth = maskWidthFor(shape);
      const localBounds = editor
        .getShapePageBounds(shape)!
        .clone()
        .expandBy(maskWidth);
      const svg = await editor.getSvgString([shape.id], {
        bounds: localBounds,
        padding: 0,
        scale,
        background: false,
        darkMode: false,
      });
      if (!svg) throw new Error("Could not render a stroke.");
      layers.push({
        image: await loadSvg(svg.svg, signal),
        x: (localBounds.x - bounds.x) * scale,
        y: (localBounds.y - bounds.y) * scale,
        w: localBounds.w * scale,
        h: localBounds.h * scale,
        stroke: strokeByShape.get(shape.id as TLShapeId)!,
        maskWidth: maskWidth * scale,
      });
      onProgress(Math.round(((index + 1) / shapes.length) * 20));
    }
    const render = (time: number) => {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      for (const layer of layers) {
        const span = timeline.spans[layer.stroke];
        const progress = strokeProgress(span, time);
        if (progress < 0) continue;
        if (progress >= 1) {
          context.drawImage(layer.image, layer.x, layer.y, layer.w, layer.h);
          continue;
        }
        // Reveal the actual exported ink with a moving mask. Completed shapes
        // retain tldraw's brush, pressure, dash, opacity, color, and fill exactly.
        const points = visibleStrokePoints(
          data.strokes[layer.stroke].points,
          span.positions,
          progress,
        );
        maskContext.clearRect(0, 0, width, height);
        maskContext.drawImage(layer.image, layer.x, layer.y, layer.w, layer.h);
        maskContext.globalCompositeOperation = "destination-in";
        maskContext.strokeStyle = maskContext.fillStyle = "#ffffff";
        maskContext.lineWidth = layer.maskWidth;
        maskContext.lineCap = maskContext.lineJoin = "round";
        maskContext.beginPath();
        const first = points[0];
        const x = (first.x - bounds.x) * scale;
        const y = (first.y - bounds.y) * scale;
        if (points.length === 1) {
          maskContext.arc(x, y, layer.maskWidth / 2, 0, Math.PI * 2);
          maskContext.fill();
        } else {
          maskContext.moveTo(x, y);
          for (const point of points.slice(1))
            maskContext.lineTo(
              (point.x - bounds.x) * scale,
              (point.y - bounds.y) * scale,
            );
          maskContext.stroke();
        }
        maskContext.globalCompositeOperation = "source-over";
        context.drawImage(overlay, 0, 0);
      }
      return context.getImageData(0, 0, width, height).data;
    };

    worker = new Worker(new URL("./gif-encoder.worker.ts", import.meta.url), {
      type: "module",
    });
    const encoder = worker;
    const request = (message: EncoderRequest): Promise<EncoderResponse> =>
      new Promise((resolve, reject) => {
        const cleanup = () => {
          encoder.removeEventListener("message", receive);
          encoder.removeEventListener("error", fail);
          signal.removeEventListener("abort", abort);
          window.clearTimeout(timeout);
        };
        const abort = () => {
          cleanup();
          reject(new DOMException("Cancelled", "AbortError"));
        };
        const receive = (event: MessageEvent<EncoderResponse>) => {
          cleanup();
          if (event.data.type === "error")
            reject(new Error(event.data.message));
          else resolve(event.data);
        };
        const fail = () => {
          cleanup();
          reject(new Error("GIF encoder could not start."));
        };
        const timeout = window.setTimeout(() => {
          cleanup();
          reject(new Error("GIF encoding timed out."));
        }, 30_000);
        encoder.addEventListener("message", receive, { once: true });
        encoder.addEventListener("error", fail, { once: true });
        signal.addEventListener("abort", abort, { once: true });
        if (signal.aborted) {
          abort();
          return;
        }
        encoder.postMessage(
          message,
          "rgba" in message ? [message.rgba.buffer] : [],
        );
      });
    await request({
      type: "init",
      rgba: render(timeline.duration),
      width,
      height,
    });
    const frameCount = Math.ceil(timeline.duration / GIF_FRAME_MS);
    for (let index = 0; index <= frameCount; index++) {
      signal.throwIfAborted();
      await request({
        type: "frame",
        rgba: render(index * GIF_FRAME_MS),
        delay: index === frameCount ? GIF_END_HOLD_MS : GIF_FRAME_MS,
      });
      onProgress(20 + Math.round(((index + 1) / (frameCount + 1)) * 80));
    }
    const result = await request({ type: "finish" });
    if (result.type !== "done") throw new Error("GIF encoding did not finish.");
    return new Blob([result.bytes], { type: "image/gif" });
  } finally {
    worker?.terminate();
    for (const layer of layers) layer.image.src = "";
    canvas.width = overlay.width = 0;
  }
}
