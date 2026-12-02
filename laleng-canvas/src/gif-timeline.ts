export type ReplayPoint = { x: number; y: number; t: number | null };
export type ReplayStroke = { points: ReplayPoint[]; durationMs: number | null };
export type ReplaySpan = {
  start: number;
  end: number;
  // Normalized point times, or distance along an older stroke without timing.
  positions: number[];
};

export const GIF_FRAME_MS = 50;
export const GIF_END_HOLD_MS = 1200;

export function buildReplayTimeline(strokes: ReplayStroke[]) {
  let cursor = 150;
  const spans: ReplaySpan[] = strokes.map((stroke) => {
    let distance = 0;
    const distances = stroke.points.map((point, index) => {
      if (index) {
        const previous = stroke.points[index - 1];
        distance += Math.hypot(point.x - previous.x, point.y - previous.y);
      }
      return distance;
    });
    const firstTime = stroke.points[0]?.t;
    const lastTime = stroke.points.at(-1)?.t;
    const timed =
      firstTime != null &&
      lastTime != null &&
      lastTime > firstTime &&
      stroke.points.every(
        (point, index) =>
          point.t !== null &&
          (index === 0 || point.t >= stroke.points[index - 1].t!),
      );
    const positions = timed
      ? stroke.points.map(
          (point) => (point.t! - firstTime!) / (lastTime! - firstTime!),
        )
      : distances.map((value, index) =>
          distance > 0
            ? value / distance
            : stroke.points.length > 1
              ? index / (stroke.points.length - 1)
              : 0,
        );
    const duration = Math.max(
      200,
      Math.min(3000, timed ? lastTime! - firstTime! : distance * 3 || 200),
    );
    const start = cursor;
    cursor += duration;
    const end = cursor;
    cursor += 100;
    return { start, end, positions };
  });
  const duration = spans.at(-1)?.end ?? 0;
  const replayDuration = Math.min(10_000, duration);
  const compression = duration > 0 ? replayDuration / duration : 1;
  for (const span of spans) {
    span.start *= compression;
    span.end = Math.min(replayDuration, span.end * compression);
  }
  return {
    spans,
    duration: Math.ceil(replayDuration / GIF_FRAME_MS) * GIF_FRAME_MS,
  };
}

export function strokeProgress(span: ReplaySpan, time: number) {
  if (time < span.start) return -1;
  if (time >= span.end) return 1;
  return (time - span.start) / (span.end - span.start);
}

export function visibleStrokePoints(
  points: ReplayPoint[],
  positions: number[],
  progress: number,
) {
  if (progress < 0 || !points.length) return [];
  if (progress >= 1) return points;
  const visible: ReplayPoint[] = [points[0]];
  for (let index = 1; index < points.length; index++) {
    if (positions[index] <= progress) {
      visible.push(points[index]);
      continue;
    }
    const previous = points[index - 1];
    const next = points[index];
    const interval = positions[index] - positions[index - 1];
    const fraction =
      interval > 0 ? (progress - positions[index - 1]) / interval : 0;
    visible.push({
      x: previous.x + (next.x - previous.x) * fraction,
      y: previous.y + (next.y - previous.y) * fraction,
      t: null,
    });
    break;
  }
  return visible;
}
