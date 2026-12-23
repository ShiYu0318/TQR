// Encoders for lib/clip.ts, loaded only when an animation is made.
import { GIFEncoder, applyPalette, quantize } from "gifenc";
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat, getFirstEncodableVideoCodec } from "mediabunny";
import { t } from "@/i18n";
import { Notice } from "./export/errors";

export interface Writer {
  ext: "mp4" | "webm" | "gif";
  /** the canvas as it is now, shown from `at` for `seconds` */
  add(g: CanvasRenderingContext2D, at: number, seconds: number): Promise<void>;
  finish(): Promise<Blob>;
  cancel(): Promise<void>;
}

/** H.264 in MP4, which every social network takes, or WebM where the browser cannot encode that */
export async function videoWriter(canvas: HTMLCanvasElement, fps: number): Promise<Writer> {
  const { width, height } = canvas, size = { width, height, bitrate: QUALITY_HIGH };
  const avc = typeof VideoEncoder === "undefined" ? null : await getFirstEncodableVideoCodec(["avc"], size);
  const codec = avc ?? (typeof VideoEncoder === "undefined" ? null : await getFirstEncodableVideoCodec(["vp9", "vp8"], size));
  if (!codec) throw new Notice(t("這個瀏覽器不能製作影片，請改選 GIF，或換用新版的 Chrome、Edge、Safari。"));
  const target = new BufferTarget(), ext = avc ? "mp4" : "webm";
  const output = new Output({ format: avc ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(), target });
  const source = new CanvasSource(canvas, { codec, bitrate: QUALITY_HIGH, keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();
  return {
    ext,
    // a pause is written as ordinary frames: some networks reject or shorten a video whose frame rate varies
    async add(_, at, seconds) {
      for (let k = Math.round(at * fps), end = Math.round((at + seconds) * fps); k < end; k++) await source.add(k / fps, 1 / fps);
    },
    async finish() {
      await output.finalize();
      return new Blob([target.buffer!], { type: `video/${ext}` });
    },
    cancel: () => output.cancel(),
  };
}

const CLEAR = 255;

/** a looping GIF; pixels that stay the same from frame to frame are left out, which keeps the file small */
export function gifWriter(w: number, h: number): Writer {
  const gif = GIFEncoder();
  let before: Uint32Array | null = null;
  return {
    ext: "gif",
    async add(g, at, seconds) {
      const { data } = g.getImageData(0, 0, w, h), now = new Uint32Array(data.buffer);
      const palette = quantize(data, CLEAR), index = applyPalette(data, palette);
      if (before) for (let i = 0; i < now.length; i++) if (now[i] === before[i]) index[i] = CLEAR;
      while (palette.length <= CLEAR) palette.push([0, 0, 0]);
      // GIF counts in hundredths of a second: round the ends, not the length, so the error does not add up
      const delay = 10 * (Math.round((at + seconds) * 100) - Math.round(at * 100));
      gif.writeFrame(index, w, h, { palette, delay, transparent: !!before, transparentIndex: CLEAR, dispose: 1 });
      before = now;
    },
    async finish() {
      gif.finish();
      return new Blob([gif.bytes() as Uint8Array<ArrayBuffer>], { type: "image/gif" });
    },
    async cancel() {},
  };
}
