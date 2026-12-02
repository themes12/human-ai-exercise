import { b64Vecs, Mat } from "tldraw";
import type { Editor, TLEventInfo, TLDrawShape, TLShapeId } from "tldraw";

export type Point = { x: number; y: number; t: number | null };
export type StoredStroke = {
  id: string;
  partIndex?: number;
  startedAt: number;
  points: [number, number, number][];
  canvasWidth: number;
  canvasHeight: number;
};
export type Stroke = {
  id: string;
  shapeId: string;
  shapeIds?: string[];
  partIndex?: number;
  source: "recorded-input" | "stored-geometry";
  startedAt: number | null;
  points: Point[];
};
type CanvasSize = { width: number; height: number };
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const round = (value: number) => Math.round(value * 1000) / 1000;

export function readStoredStrokes(value: unknown): StoredStroke[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (stroke): stroke is StoredStroke =>
      stroke &&
      typeof stroke.id === "string" &&
      (stroke.partIndex === undefined ||
        (Number.isInteger(stroke.partIndex) && stroke.partIndex >= 0)) &&
      finite(stroke.startedAt) &&
      stroke.startedAt >= 0 &&
      finite(stroke.canvasWidth) &&
      stroke.canvasWidth > 0 &&
      finite(stroke.canvasHeight) &&
      stroke.canvasHeight > 0 &&
      Array.isArray(stroke.points) &&
      stroke.points.length > 0 &&
      stroke.points.every(
        (point: unknown, index: number) =>
          Array.isArray(point) &&
          point.length === 3 &&
          point.every(finite) &&
          point[2] >= 0 &&
          (index === 0 || point[2] >= stroke.points[index - 1][2]),
      ),
  );
}

export function normalizeStrokes(strokes: Stroke[]) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const stroke of strokes)
    for (const point of stroke.points) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    }
  if (!Number.isFinite(minX)) minX = minY = maxX = maxY = 0;
  const width = maxX - minX,
    height = maxY - minY;
  const extent = Math.max(width, height);
  const scale = extent > 0 ? 255 / extent : 1;
  const drawing = strokes.map((stroke) => [
    stroke.points.map((p) =>
      extent > 0
        ? Math.max(0, Math.min(255, Math.round(((p.x - minX) / extent) * 255)))
        : 0,
    ),
    stroke.points.map((p) =>
      extent > 0
        ? Math.max(0, Math.min(255, Math.round(((p.y - minY) / extent) * 255)))
        : 0,
    ),
  ]);
  return { drawing, bounds: { x: minX, y: minY, width, height }, scale };
}

export function buildStrokeDocument(
  strokes: Stroke[],
  name: string,
  canvas: CanvasSize,
  ignoredShapeCount = 0,
) {
  const normalized = normalizeStrokes(strokes);
  const hasCompleteTiming =
    strokes.length > 0 &&
    strokes.every(
      (stroke) =>
        stroke.startedAt !== null &&
        stroke.points.every((point) => point.t !== null),
    );
  const firstPointAt = hasCompleteTiming
    ? Math.min(...strokes.map((stroke) => stroke.startedAt!))
    : null;
  return {
    format: "crossdraw.quickdraw.v1",
    name,
    coordinateSystem: {
      origin: "canvas-top-left",
      xDirection: "right",
      yDirection: "down",
      units: "CSS pixels",
      canvas,
    },
    strokeCount: strokes.length,
    pointCount: strokes.reduce((sum, stroke) => sum + stroke.points.length, 0),
    ignoredShapeCount,
    // QuickDraw simplified-style array layout. Only translate, scale, and round;
    // do not claim the dataset's separate resampling / RDP preprocessing.
    drawing: normalized.drawing,
    rawDrawing: strokes.map((stroke) => [
      stroke.points.map((p) => p.x),
      stroke.points.map((p) => p.y),
    ]),
    timedDrawing: hasCompleteTiming
      ? strokes.map((stroke) => [
          stroke.points.map((p) => p.x),
          stroke.points.map((p) => p.y),
          stroke.points.map((p) =>
            Math.round(stroke.startedAt! - firstPointAt! + p.t!),
          ),
        ])
      : null,
    normalization: {
      range: [0, 255],
      bounds: normalized.bounds,
      scale: normalized.scale,
      method:
        "translate to top-left, uniformly scale, round; no resampling or simplification",
    },
    timing: {
      availableForAllStrokes: hasCompleteTiming,
      units: "milliseconds",
      origin: "first recorded point in this drawing",
      capture:
        "monotonic time sampled from tldraw pointer events; legacy timing is unavailable",
    },
    strokes: strokes.map((stroke, index) => ({
      id: stroke.id,
      shapeId: stroke.shapeId,
      shapeIds: stroke.shapeIds || [stroke.shapeId],
      order: index + 1,
      source: stroke.source,
      startedAt:
        stroke.startedAt === null
          ? null
          : new Date(stroke.startedAt).toISOString(),
      start: stroke.points.length
        ? { x: stroke.points[0].x, y: stroke.points[0].y }
        : null,
      end: stroke.points.length
        ? { x: stroke.points.at(-1)!.x, y: stroke.points.at(-1)!.y }
        : null,
      pointCount: stroke.points.length,
      durationMs: stroke.points.at(-1)?.t ?? null,
      points: stroke.points,
    })),
  };
}

// tldraw splits long gestures into several draw shapes for performance.
// Reassemble adjacent surviving parts, without drawing a bridge over erased parts.
export function mergeStrokeParts(strokes: Stroke[]): Stroke[] {
  const result = strokes.filter(
    (stroke) => stroke.source === "stored-geometry",
  );
  const gestures = new Map<string, Stroke[]>();
  for (const stroke of strokes) {
    if (stroke.source !== "recorded-input") continue;
    const parts = gestures.get(stroke.id) || [];
    parts.push(stroke);
    gestures.set(stroke.id, parts);
  }
  for (const parts of gestures.values()) {
    parts.sort((a, b) => (a.partIndex || 0) - (b.partIndex || 0));
    let run: Stroke[] = [];
    const flush = () => {
      if (!run.length) return;
      const first = run[0];
      const points: Point[] = [];
      const offset = first.points[0].t || 0;
      for (const part of run)
        for (const point of part.points) {
          const previous = points.at(-1);
          const t = point.t === null ? null : point.t - offset;
          if (
            !previous ||
            point.x !== previous.x ||
            point.y !== previous.y ||
            t !== previous.t
          )
            points.push({ x: point.x, y: point.y, t });
        }
      result.push({
        ...first,
        id: `${first.id}:${first.partIndex || 0}:${first.shapeId}`,
        shapeIds: run.map((part) => part.shapeId),
        startedAt: first.startedAt === null ? null : first.startedAt + offset,
        points,
      });
      run = [];
    };
    for (const part of parts) {
      if (
        run.length &&
        (part.partIndex || 0) !== (run.at(-1)!.partIndex || 0) + 1
      )
        flush();
      run.push(part);
    }
    flush();
  }
  return result;
}

export function getStrokeDocument(editor: Editor, name: string) {
  const shapes = editor.getCurrentPageShapesSorted();
  const strokes: Stroke[] = [];
  let ignored = 0;
  for (const shape of shapes) {
    if (shape.type !== "draw") {
      ignored++;
      continue;
    }
    const draw = shape as TLDrawShape;
    if (!draw.props.isComplete) continue;
    const transform = editor.getShapePageTransform(draw);
    const toPage = (x: number, y: number) => {
      const point = Mat.applyToPoint(transform, {
        x: x * draw.props.scaleX,
        y: y * draw.props.scaleY,
      });
      return { x: round(point.x), y: round(point.y) };
    };
    const recorded = readStoredStrokes(draw.meta.crossdrawStrokes);
    if (recorded.length) {
      for (const stroke of recorded)
        strokes.push({
          id: stroke.id,
          shapeId: shape.id,
          partIndex: stroke.partIndex || 0,
          source: "recorded-input",
          startedAt: stroke.startedAt,
          points: stroke.points.map(([x, y, t]) => ({ ...toPage(x, y), t })),
        });
    } else {
      const points = draw.props.segments
        .flatMap((segment) => b64Vecs.decodePoints(segment.path, segment.dim))
        .map((point) => ({ ...toPage(point.x, point.y), t: null }));
      if (points.length)
        strokes.push({
          id: `${shape.id}:geometry`,
          shapeId: shape.id,
          source: "stored-geometry",
          startedAt: null,
          points,
        });
    }
  }
  // Old drawings have no trustworthy chronology: retain their document order.
  // Recorded pen-down / pen-up strokes follow their persisted capture times.
  const visibleStrokes = mergeStrokeParts(strokes);
  visibleStrokes.sort((a, b) =>
    a.startedAt === null
      ? b.startedAt === null
        ? 0
        : -1
      : b.startedAt === null
        ? 1
        : a.startedAt - b.startedAt,
  );
  const bounds = editor.getViewportScreenBounds();
  return buildStrokeDocument(
    visibleStrokes,
    name,
    { width: round(bounds.w), height: round(bounds.h) },
    ignored,
  );
}

/** Store the original pointer samples with the draw shape so erase, undo,
 * reload, and .tldr backup all keep the same stroke-data lifecycle. */
export function installStrokeRecording(editor: Editor) {
  type Capture = {
    id: string;
    pointerId: number;
    startedAt: number;
    shapeId: TLShapeId | null;
    parts: { shapeId: TLShapeId; from: number }[];
    points: [number, number, number][];
    canvasWidth: number;
    canvasHeight: number;
  };
  let capture: Capture | null = null;
  const now = () => performance.timeOrigin + performance.now();

  const assignShape = (shapeId: TLShapeId) => {
    if (capture && capture.shapeId !== shapeId) {
      capture.parts.push({
        shapeId,
        from: Math.max(0, capture.points.length - 1),
      });
      capture.shapeId = shapeId;
    }
  };
  const afterCreate = editor.sideEffects.registerAfterCreateHandler(
    "shape",
    (shape) => {
      if (capture && shape.type === "draw") assignShape(shape.id);
    },
  );
  const afterChange = editor.sideEffects.registerAfterChangeHandler(
    "shape",
    (previous, next) => {
      if (
        capture &&
        previous.type === "draw" &&
        next.type === "draw" &&
        previous.props.segments !== next.props.segments
      )
        assignShape(next.id);
    },
  );

  const append = (event: Extract<TLEventInfo, { type: "pointer" }>) => {
    if (!capture || event.pointerId !== capture.pointerId) return;
    const point = editor.screenToPage(event.point);
    const elapsed = Math.max(
      capture.points.at(-1)?.[2] ?? 0,
      Math.round(now() - capture.startedAt),
    );
    const previous = capture.points.at(-1);
    // Retain a stationary pen-up with its later time, but skip exact duplicate events.
    if (
      !previous ||
      point.x !== previous[0] ||
      point.y !== previous[1] ||
      elapsed !== previous[2]
    )
      capture.points.push([point.x, point.y, elapsed]);
  };

  const finish = () => {
    const completed = capture;
    capture = null;
    if (!completed?.shapeId) return;
    for (const [partIndex, part] of completed.parts.entries()) {
      const shape = editor.getShape<TLDrawShape>(part.shapeId);
      if (!shape || shape.type !== "draw" || !shape.props.isComplete) continue;
      const end = completed.parts[partIndex + 1]?.from;
      const stroke: StoredStroke = {
        id: completed.id,
        partIndex,
        startedAt: completed.startedAt,
        canvasWidth: completed.canvasWidth,
        canvasHeight: completed.canvasHeight,
        points: completed.points
          .slice(part.from, end === undefined ? undefined : end + 1)
          .map(([x, y, t]) => {
            const local = editor.getPointInShapeSpace(shape, { x, y });
            return [
              round(local.x / shape.props.scaleX),
              round(local.y / shape.props.scaleY),
              t,
            ];
          }),
      };
      editor.updateShape<TLDrawShape>({
        id: shape.id,
        type: "draw",
        meta: {
          ...shape.meta,
          crossdrawStrokes: [
            ...readStoredStrokes(shape.meta.crossdrawStrokes),
            stroke,
          ],
        },
      });
    }
  };

  const beforeEvent = (event: TLEventInfo) => {
    if (event.type !== "pointer") return;
    if (
      event.name === "pointer_down" &&
      event.button === 0 &&
      editor.getCurrentToolId() === "draw" &&
      !editor.inputs.keys.has("Space")
    ) {
      const viewport = editor.getViewportScreenBounds();
      const point = editor.screenToPage(event.point);
      capture = {
        id: crypto.randomUUID(),
        pointerId: event.pointerId,
        startedAt: now(),
        shapeId: null,
        parts: [],
        points: [[point.x, point.y, 0]],
        canvasWidth: round(viewport.w),
        canvasHeight: round(viewport.h),
      };
    } else if (event.name === "pointer_move" || event.name === "pointer_up")
      append(event);
  };
  const afterEvent = (event: TLEventInfo) => {
    if (
      event.type === "pointer" &&
      event.name === "pointer_up" &&
      capture?.pointerId === event.pointerId
    )
      finish();
    if (event.type === "misc" && event.name === "complete") finish();
    if (
      event.type === "misc" &&
      (event.name === "cancel" || event.name === "interrupt")
    )
      capture = null;
    // Escape / temporary native gestures must not leave a hidden Select or Hand tool active.
    if (!["draw", "eraser"].includes(editor.getCurrentToolId()))
      editor.setCurrentTool("draw");
  };
  editor.on("before-event", beforeEvent);
  editor.on("event", afterEvent);
  return () => {
    capture = null;
    afterCreate();
    afterChange();
    editor.off("before-event", beforeEvent);
    editor.off("event", afterEvent);
  };
}
