import { applyPalette, GIFEncoder, quantize } from "gifenc";

export type EncoderRequest =
  | { type: "init"; rgba: Uint8ClampedArray; width: number; height: number }
  | { type: "frame"; rgba: Uint8ClampedArray; delay: number }
  | { type: "finish" };
export type EncoderResponse =
  | { type: "ready" }
  | { type: "done"; bytes: Uint8Array<ArrayBuffer> }
  | { type: "error"; message: string };

let encoder = GIFEncoder();
let palette: number[][] = [];
let width = 0;
let height = 0;
let first = true;

self.onmessage = (event: MessageEvent<EncoderRequest>) => {
  try {
    const request = event.data;
    if (request.type === "init") {
      encoder = GIFEncoder();
      width = request.width;
      height = request.height;
      // One palette from the finished drawing prevents flickering between frames.
      palette = quantize(request.rgba, 256);
      first = true;
    } else if (request.type === "frame") {
      encoder.writeFrame(applyPalette(request.rgba, palette), width, height, {
        palette: first ? palette : undefined,
        delay: request.delay,
        repeat: 0,
        dispose: 1,
      });
      first = false;
    } else {
      encoder.finish();
      const bytes = encoder.bytes();
      self.postMessage({ type: "done", bytes } satisfies EncoderResponse, {
        transfer: [bytes.buffer],
      });
      return;
    }
    self.postMessage({ type: "ready" } satisfies EncoderResponse);
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : "GIF encoding failed.",
    } satisfies EncoderResponse);
  }
};
