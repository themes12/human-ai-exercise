# CrossDraw

A minimal drawing canvas built with React 19, TypeScript, tldraw 5.6, and Vite 8.

The interface is in English, with a full-width, locked canvas and two tools: **Draw (D)** and **Eraser (E)**. There is no sidebar, Select tool, or Hand tool. Panning, zooming, edge scrolling, and canvas double-click text creation are disabled. The camera stays at `(0, 0)` and 100% zoom, so one canvas unit is one CSS pixel. Undo and redo remain available with Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z. The Eraser removes whole strokes.

## Run locally

Open a terminal in this folder:

```powershell
npm install
npm run dev
```

Open the URL printed by Vite, normally **http://127.0.0.1:5173/**.

## Drawings and files

Click the arrow next to the drawing name to switch drawings, create a blank drawing, or open a `.tldr` file. Click the drawing name to rename it. Existing drawings from the earlier version remain available; the original browser storage keys are retained.

The **Export** button supports animated GIF, PNG, SVG, and `.tldr`. PNG and SVG contain the current page. `.tldr` files contain all pages, including recorded stroke metadata, and can be imported as a new drawing. Large imported drawings may extend outside the fixed viewport; no automatic pan or zoom is applied.

### Animated GIF

Choose **Export → Animated GIF** to download a looping replay of the surviving freehand strokes on the current page. The replay progressively reveals the original tldraw ink, preserves the drawing's aspect ratio, and uses a white background. The longest side is at most 512 pixels, with 20 frames per second and a 1.2-second hold on the finished drawing. Filled strokes show their complete fill when the stroke finishes.

Recorded point timing controls movement within each stroke. Pauses between strokes are shortened, individual stroke durations are bounded, and drawing playback is compressed to at most 10 seconds before the final hold. Older strokes without timing replay at a constant distance per second in document order. This is a drawing replay, not a screen recording or a full history of erased/undone marks. Non-freehand objects from imported files are excluded; use PNG or SVG for an image of every object on the page.

GIF rendering and encoding happen locally in the browser. The encoder runs in a Web Worker, with one frame in flight at a time and a shared palette to avoid color flicker. Progress and **Cancel** are available during export; closing the dialog also cancels it. Export does not modify the drawing, recorded data, or undo history. The `gifenc` encoder is bundled, with no CDN or upload required for GIF creation.

## Stroke data

Choose **Stroke data** in the header to inspect each stroke's start, end, point count, and duration, then choose **Download JSON**. Data covers completed freehand strokes on the current page. Other shape types are counted as excluded. Coordinates use the canvas's top-left as `(0, 0)`, with x increasing rightwards and y increasing downwards. They are CSS pixels rather than physical display pixels. A pen-down / pen-up gesture is a stroke.

The exported object contains:

- `drawing`: QuickDraw-style `[[x[], y[]], ...]` arrays. All strokes share a translation to the drawing bounds' top-left and a uniform scale into 0–255. The aspect ratio is retained. No resampling or Ramer–Douglas–Peucker simplification is performed.
- `rawDrawing`: the original canvas-pixel `[[x[], y[]], ...]` arrays.
- `timedDrawing`: `[[x[], y[], t[]], ...]`, where t is integer milliseconds from the drawing's first recorded point, including pauses between strokes. This is `null` when any stroke lacks timing.
- `strokes`: persistent IDs, source, start/end coordinates, duration, and every sampled `{ x, y, t }` point. Here each point's t is relative to that stroke's own pen-down.
- `coordinateSystem`, `normalization`, and `timing`: units, current canvas size, scale, bounds, and capture details.

New strokes capture coordinates and monotonic elapsed time from tldraw pointer events. Samples are stored in shape metadata, so erase/undo, browser persistence, and `.tldr` export/import keep data and drawing together. Erased strokes are excluded. Existing/imported strokes without capture metadata are decoded from their stored geometry with translation, rotation, and scaling applied; their timestamps and duration remain `null`. Their relative chronology is unknown, so document order is retained ahead of timestamped strokes. No timestamps or category/recognition metadata are invented.

Long gestures can span multiple native tldraw shapes. Their adjacent parts are merged into one exported stroke. If an intermediate part is erased, the surviving runs are exported separately so the data does not connect across the erased gap.

The array layouts follow the [Quick, Draw! dataset documentation](https://github.com/googlecreativelab/quickdraw-dataset#the-raw-moderated-dataset). This is a user-created drawing export, not a Google dataset record.

`examples/strokes.example.json` is an export of three actual browser-test strokes, with 30 sampled points and recorded timing. Tests covered known screen-to-canvas coordinates, locked scrolling and zoom shortcuts, erasing and undo, and persistence after refresh. Eight automated data tests cover normalization, timestamps, legacy geometry transforms, deletion, and long-stroke merging.

Drawings and image assets save automatically in this browser's IndexedDB. Metadata is stored in localStorage. Browser, hostname, and port each affect which local storage is used. Clearing website data removes locally saved work, so export `.tldr` backups. There is no cloud sync or multiplayer backend. Existing drawing contents and custom drawing names remain as authored.

Google Fonts and the standard tldraw assets require internet access.

## Check and build

```powershell
npm run check
npm test
npm run build
```

The build output is in `dist/`. Vite may report a large bundle warning for the tldraw canvas SDK.

## Production license

This project runs locally as requested. Production use requires an active [tldraw license key](https://tldraw.dev/community/license). Copy `.env.example` to `.env.local` and set the public key:

```dotenv
VITE_TLDRAW_LICENSE_KEY=your-tldraw-license-key
```

Rebuild before hosting `dist/`. No cloud service or hosted deployment has been created.

## Source

- `src/CrossDraw.tsx`: locked canvas, two-tool toolbar, drawing picker, stroke inspector, import, and export
- `src/gif-export.ts`, `src/gif-timeline.ts`: stroke replay rendering and bounded playback timing
- `src/gif-encoder.worker.ts`: GIF encoding off the main thread
- `src/stroke-data.ts`: pointer recording, geometry extraction, and QuickDraw-style serialization
- `src/crossdraw.css`: visual theme and responsive layout
- `src/main.tsx`: React entry point
