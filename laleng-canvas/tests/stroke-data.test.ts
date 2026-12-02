import assert from "node:assert/strict";
import { test } from "node:test";
import { b64Vecs, Mat } from "tldraw";
import type { Editor } from "tldraw";
import {
  buildStrokeDocument,
  getStrokeDocument,
  normalizeStrokes,
  readStoredStrokes,
  mergeStrokeParts,
} from "../src/stroke-data.ts";
import type { Stroke } from "../src/stroke-data.ts";

const stroke = (
  points: Stroke["points"],
  startedAt: number | null = null,
): Stroke => ({
  id: "stroke-1",
  shapeId: "shape:one",
  source: startedAt === null ? "stored-geometry" : "recorded-input",
  startedAt,
  points,
});
const canvas = { width: 800, height: 600 };

test("normalization uses the whole drawing and preserves aspect ratio across strokes", () => {
  const result = normalizeStrokes([
    stroke([
      { x: -20, y: 10, t: null },
      { x: 180, y: 110, t: null },
    ]),
    { ...stroke([{ x: 80, y: 60, t: null }]), id: "stroke-2" },
  ]);
  assert.deepEqual(result.drawing, [
    [
      [0, 255],
      [0, 128],
    ],
    [[128], [64]],
  ]);
  assert.deepEqual(result.bounds, { x: -20, y: 10, width: 200, height: 100 });
  assert.equal(result.scale, 1.275);
});

test("an empty drawing and a single-point stroke produce finite valid JSON", () => {
  const empty = buildStrokeDocument([], "Empty", canvas);
  assert.deepEqual(empty.drawing, []);
  assert.equal(empty.pointCount, 0);
  assert.equal(empty.timedDrawing, null);
  const dot = buildStrokeDocument(
    [stroke([{ x: 9, y: 12, t: 0 }], 1000)],
    "Dot",
    canvas,
  );
  assert.deepEqual(dot.drawing, [[[0], [0]]]);
  assert.deepEqual(dot.timedDrawing, [[[9], [12], [0]]]);
  assert.equal(dot.strokes[0].durationMs, 0);
  assert.ok(!JSON.stringify(dot).includes("NaN"));
});

test("timed QuickDraw arrays retain pauses between pen-up and the next pen-down", () => {
  const result = buildStrokeDocument(
    [
      stroke(
        [
          { x: 10, y: 20, t: 0 },
          { x: 30, y: 40, t: 125 },
        ],
        1000,
      ),
      {
        ...stroke(
          [
            { x: 50, y: 60, t: 0 },
            { x: 70, y: 80, t: 90 },
          ],
          1500,
        ),
        id: "stroke-2",
      },
    ],
    "Timed",
    canvas,
  );
  assert.deepEqual(result.timedDrawing, [
    [
      [10, 30],
      [20, 40],
      [0, 125],
    ],
    [
      [50, 70],
      [60, 80],
      [500, 590],
    ],
  ]);
  assert.deepEqual(result.strokes[1].start, { x: 50, y: 60 });
  assert.deepEqual(result.strokes[1].end, { x: 70, y: 80 });
  assert.equal(result.strokes[1].durationMs, 90);
});

test("legacy timing is never invented, including a mix of old and recorded strokes", () => {
  const result = buildStrokeDocument(
    [
      stroke([{ x: 3, y: 4, t: null }]),
      { ...stroke([{ x: 8, y: 9, t: 0 }], 1000), id: "stroke-2" },
    ],
    "Mixed",
    canvas,
  );
  assert.equal(result.timedDrawing, null);
  assert.equal(result.timing.availableForAllStrokes, false);
  assert.equal(result.strokes[0].durationMs, null);
  assert.deepEqual(result.rawDrawing, [
    [[3], [4]],
    [[8], [9]],
  ]);
});

test("stroke metadata rejects malformed or decreasing timestamps", () => {
  const good = {
    id: "one",
    startedAt: 1000,
    canvasWidth: 800,
    canvasHeight: 600,
    points: [
      [0, 0, 0],
      [2, 3, 10],
    ],
  };
  assert.deepEqual(readStoredStrokes([good]), [good]);
  assert.deepEqual(
    readStoredStrokes([
      {},
      { ...good, points: [[0, 0, -1]] },
      {
        ...good,
        points: [
          [0, 0, 20],
          [2, 3, 5],
        ],
      },
      { ...good, canvasWidth: Infinity },
    ]),
    [],
  );
});

test("legacy geometry respects translation, rotation, lazy resize and does not mistake pressure for time", () => {
  const draw = {
    id: "shape:legacy",
    type: "draw",
    meta: {},
    props: {
      isComplete: true,
      scaleX: 2,
      scaleY: 3,
      segments: [
        {
          type: "free",
          path: b64Vecs.encodePoints([
            { x: 0, y: 0, z: 0.4 },
            { x: 10, y: 20, z: 0.9 },
          ]),
        },
      ],
    },
  };
  const editor = {
    getCurrentPageShapesSorted: () => [
      draw,
      { id: "shape:note", type: "note" },
    ],
    getShapePageTransform: () => new Mat(0, 1, -1, 0, 100, 200),
    getViewportScreenBounds: () => ({ w: 800, h: 600 }),
  } as unknown as Editor;
  const result = getStrokeDocument(editor, "Transformed");
  assert.deepEqual(result.rawDrawing, [
    [
      [100, 40],
      [200, 220],
    ],
  ]);
  assert.equal(result.ignoredShapeCount, 1);
  assert.equal(result.timedDrawing, null);
  assert.equal(result.strokes[0].points[1].t, null);
});

test("erasing removes associated data and undo restores its persisted metadata", () => {
  const draw = {
    id: "shape:new",
    type: "draw",
    meta: {
      crossdrawStrokes: [
        {
          id: "captured",
          startedAt: 1000,
          canvasWidth: 800,
          canvasHeight: 600,
          points: [
            [0, 0, 0],
            [10, 20, 50],
          ],
        },
      ],
    },
    props: { isComplete: true, scaleX: 1, scaleY: 1 },
  };
  let shapes: unknown[] = [draw];
  const editor = {
    getCurrentPageShapesSorted: () => shapes,
    getShapePageTransform: () => new Mat(1, 0, 0, 1, 30, 40),
    getViewportScreenBounds: () => ({ w: 800, h: 600 }),
  } as unknown as Editor;
  const before = getStrokeDocument(editor, "Captured");
  assert.deepEqual(before.rawDrawing, [
    [
      [30, 40],
      [40, 60],
    ],
  ]);
  shapes = [];
  assert.equal(getStrokeDocument(editor, "Captured").strokeCount, 0);
  shapes = [JSON.parse(JSON.stringify(draw))];
  assert.deepEqual(getStrokeDocument(editor, "Captured"), before);
});

test("long gestures merge across native shape splits and never bridge an erased middle part", () => {
  const parts = [0, 1, 2].map((index) => ({
    ...stroke(
      [
        { x: index * 10, y: 0, t: index * 100 },
        { x: (index + 1) * 10, y: 0, t: (index + 1) * 100 },
      ],
      1000,
    ),
    id: "long-gesture",
    shapeId: `shape:${index}`,
    partIndex: index,
  }));
  const whole = mergeStrokeParts(parts);
  assert.equal(whole.length, 1);
  assert.deepEqual(
    whole[0].points.map((p) => p.x),
    [0, 10, 20, 30],
  );
  assert.deepEqual(whole[0].shapeIds, ["shape:0", "shape:1", "shape:2"]);
  const erased = mergeStrokeParts([parts[0], parts[2]]);
  assert.equal(erased.length, 2);
  assert.deepEqual(erased[1].points, [
    { x: 20, y: 0, t: 0 },
    { x: 30, y: 0, t: 100 },
  ]);
  assert.equal(erased[1].startedAt, 1200);
});
