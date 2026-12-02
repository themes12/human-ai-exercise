import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildReplayTimeline,
  GIF_FRAME_MS,
  strokeProgress,
  visibleStrokePoints,
} from "../src/gif-timeline.ts";

test("recorded movement uses elapsed point times, not a uniform point index", () => {
  const points = [
    { x: 0, y: 0, t: 0 },
    { x: 100, y: 0, t: 900 },
    { x: 100, y: 100, t: 1000 },
  ];
  const { spans } = buildReplayTimeline([{ points, durationMs: 1000 }]);
  assert.deepEqual(spans[0].positions, [0, 0.9, 1]);
  assert.equal(spans[0].end - spans[0].start, 1000);
  const visible = visibleStrokePoints(points, spans[0].positions, 0.45);
  assert.equal(visible.at(-1)?.x, 50);
  assert.equal(visible.at(-1)?.y, 0);
});

test("legacy strokes move at a consistent distance without fabricated timestamps", () => {
  const points = [
    { x: 0, y: 0, t: null },
    { x: 1, y: 0, t: null },
    { x: 100, y: 0, t: null },
  ];
  const { spans } = buildReplayTimeline([{ points, durationMs: null }]);
  assert.deepEqual(spans[0].positions, [0, 0.01, 1]);
  assert.equal(
    visibleStrokePoints(points, spans[0].positions, 0.5).at(-1)?.x,
    50,
  );
  assert.ok(points.every((point) => point.t === null));
});

test("the replay is bounded, keeps every stroke in order, and completes on its last frame", () => {
  const strokes = Array.from({ length: 200 }, () => ({
    points: [
      { x: 0, y: 0, t: 0 },
      { x: 300, y: 200, t: 20_000 },
    ],
    durationMs: 20_000,
  }));
  const { spans, duration } = buildReplayTimeline(strokes);
  assert.ok(duration <= 10_000);
  assert.equal(duration % GIF_FRAME_MS, 0);
  assert.equal(spans.length, 200);
  for (let index = 0; index < spans.length; index++) {
    assert.ok(spans[index].end > spans[index].start);
    if (index) assert.ok(spans[index].start > spans[index - 1].end);
    assert.equal(strokeProgress(spans[index], duration), 1);
  }
});

test("single-point taps, stationary samples and empty input stay finite", () => {
  assert.equal(buildReplayTimeline([]).duration, 0);
  for (const points of [
    [{ x: 4, y: 9, t: null }],
    [
      { x: 4, y: 9, t: 0 },
      { x: 4, y: 9, t: 0 },
    ],
  ]) {
    const { spans } = buildReplayTimeline([{ points, durationMs: null }]);
    assert.ok(spans[0].positions.every(Number.isFinite));
    assert.deepEqual(visibleStrokePoints(points, spans[0].positions, -1), []);
    assert.deepEqual(
      visibleStrokePoints(points, spans[0].positions, 1),
      points,
    );
    assert.ok(
      visibleStrokePoints(points, spans[0].positions, 0.5).every(
        (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
      ),
    );
  }
});
