// Animations and pictures for social media: the camera faces each code and waits there, so people can scan the post
// itself. Every pause is read back with the scanner of the 3D view before the file is offered.
import lockupDark from "../../../../assets/brand/lockup-on-dark.svg";
import lockupLight from "../../../../assets/brand/lockup-on-light.svg";
import { useStudio } from "@/store";
import { t } from "@/i18n";
import { takeShot, type Shot } from "@/three/Film";
import { ISO_AZIMUTH, ISO_ELEVATION } from "@/three/live";
import { clipSize, type ClipSettings } from "./clipSettings";
import { payloadPreview } from "./content";
import { Notice } from "./export/errors";
import { zipStore } from "./export/formats";
import { readShot } from "./scan";
import { sculptureStops, tileStops, tourAt, tourFrames, type Pose, type Stop } from "./tour";

const FPS = { video: 30, gif: 15 };

/** the codes of the model on screen that a tour stops at */
export function currentStops(): Stop[] {
  const { model, result, links, tile } = useStudio.getState();
  return model === "tile" ? tileStops(tile.model) : sculptureStops(result, links);
}

export interface Clip {
  blob: Blob;
  /** what the browser made: mp4 or webm for a video, zip for a set */
  ext: "mp4" | "webm" | "gif" | "zip";
  /** a picture to show for a set */
  cover: Blob | null;
  seconds: number;
  size: [number, number];
  /** names of the directions whose pause the scanner could not read */
  unread: string[];
  stops: number;
}

interface Job {
  settings: ClipSettings;
  /** called with 0..1 */
  onProgress(share: number): void;
  signal: AbortSignal;
}

function picture(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });
}

const SANS = "'IBM Plex Sans', 'Noto Sans TC', sans-serif", MONO = "'IBM Plex Mono', 'Noto Sans TC', monospace";

function fit(g: CanvasRenderingContext2D, text: string, width: number): string {
  if (g.measureText(text).width <= width) return text;
  const chars = [...text];
  while (chars.length > 1 && g.measureText(chars.join("") + "…").width > width) chars.pop();
  return chars.join("") + "…";
}

/** how far the picture has changed to the silhouette: fully while still, back again soon after the turn begins */
export const silhouetteShare = (near: number) => Math.max(0, Math.min(1, (near - 0.5) / 0.45));

/** draws finished frames, model and lettering, on one canvas */
async function painter({ format, ratio, title, captions, logo, silhouette }: ClipSettings, stops: Stop[]) {
  const [W, H] = clipSize(format, ratio), u = Math.min(W, H) / 1080;
  const canvas = document.createElement("canvas"), layer = document.createElement("canvas");
  canvas.width = layer.width = W;
  canvas.height = layer.height = H;
  const g = canvas.getContext("2d", { willReadFrequently: true })!, over = layer.getContext("2d")!;
  await document.fonts?.ready;
  const logos = logo ? { dark: await picture(lockupDark), light: await picture(lockupLight) } : null;
  const { model, look } = useStudio.getState(), mixes = model === "sil" && look.look !== "sil" && silhouette;
  // Reels, Shorts and Stories lay their own buttons over the ends of an upright video
  const [headroom, footroom] = ratio === "9:16" ? [0.09 * H, 0.17 * H] : [0, 0], floor = H - footroom;
  const heading = title.trim(), top = Math.round(headroom + (heading ? 150 : logo ? 96 : 40) * u), bottom = Math.round(footroom + (captions ? 150 : 40) * u);

  const shoot = (pose: Pick<Pose, "azimuth" | "elevation" | "near">, black: boolean) => {
    if (!takeShot) throw new Notice(t("畫面還沒準備好。"));
    const shot: Shot = { azimuth: pose.azimuth, elevation: pose.elevation, near: pose.near, width: W, height: H, top, bottom, silhouette: black };
    return takeShot(shot);
  };

  const paint = async (pose: Pose | (Pick<Pose, "azimuth" | "elevation" | "near"> & { stop: -1 })) => {
    const share = mixes && pose.stop >= 0 ? silhouetteShare(pose.near) : 0;
    g.globalAlpha = 1;
    g.putImageData(await shoot(pose, share === 1), 0, 0);
    if (share > 0 && share < 1) {
      over.putImageData(await shoot(pose, true), 0, 0);
      g.globalAlpha = share;
      g.drawImage(layer, 0, 0);
      g.globalAlpha = 1;
    }
    // dark lettering on a light sky and the other way round
    const [r, gr, b] = g.getImageData(Math.round(W / 2), Math.max(1, Math.round(20 * u)), 1, 1).data;
    const light = 0.299 * r + 0.587 * gr + 0.114 * b > 140;
    g.textBaseline = "middle";
    if (heading) {
      g.textAlign = "center";
      g.fillStyle = light ? "#0d1117" : "#e6edf3";
      g.font = `700 ${Math.round(54 * u)}px ${SANS}`;
      g.fillText(fit(g, heading, W - 80 * u), W / 2, headroom + 82 * u);
    }
    if (logos) {
      const img = light ? logos.light : logos.dark, h = 40 * u, w = (h * img.width) / img.height;
      // with a line of text at the top the logo moves to the corner below
      if (heading) g.drawImage(img, W - w - 32 * u, floor - h - (captions ? 24 * u : 32 * u), w, h);
      else g.drawImage(img, (W - w) / 2, headroom + 32 * u, w, h);
    }
    if (captions && pose.stop >= 0) {
      const { name, link } = stops[pose.stop], alpha = Math.max(0, Math.min(1, (pose.near - 0.4) / 0.4));
      if (!alpha) return;
      const pad = 28 * u, gap = 18 * u, h = 68 * u, y = floor - h - (heading && logos ? 76 : 40) * u;
      g.globalAlpha = alpha;
      g.textAlign = "left";
      g.font = `600 ${Math.round(30 * u)}px ${SANS}`;
      const label = t(name), lw = g.measureText(label).width;
      g.font = `400 ${Math.round(28 * u)}px ${MONO}`;
      const text = fit(g, payloadPreview(link).replace(/^https?:\/\//, ""), W - 80 * u - 2 * pad - gap - lw), tw = g.measureText(text).width;
      const w = 2 * pad + lw + gap + tw, x = (W - w) / 2;
      g.fillStyle = "#0d1117";
      g.beginPath();
      g.roundRect(x, y, w, h, 14 * u);
      g.fill();
      g.fillStyle = "#e6edf3";
      g.fillText(text, x + pad + lw + gap, y + h / 2 + 2 * u);
      g.fillStyle = "#4493f8";
      g.font = `600 ${Math.round(30 * u)}px ${SANS}`;
      g.fillText(label, x + pad, y + h / 2 + 2 * u);
      g.globalAlpha = 1;
    }
  };
  return { canvas, g, paint, W, H };
}

const png = (cv: HTMLCanvasElement) => new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), "image/png"));

/** make the file; the model on screen is what it shows, so the page keeps it still meanwhile */
export async function makeClip({ settings, onProgress, signal }: Job): Promise<Clip> {
  const stops = currentStops();
  if (!stops.length) throw new Notice(t("請先產生模型。"));
  const { canvas, g, paint, W, H } = await painter(settings, stops), unread: string[] = [];
  const check = async (stop: number) => {
    if ((await readShot(g.getImageData(0, 0, W, H))) !== stops[stop].link) unread.push(stops[stop].name);
  };
  const done = (blob: Blob, ext: Clip["ext"], seconds: number, cover: Blob | null = null): Clip => ({ blob, ext, cover, seconds, size: [W, H], unread, stops: stops.length });

  if (settings.format === "set") {
    const files: { name: string; data: Uint8Array }[] = [];
    let cover: Blob | null = null;
    const add = async (id: string) => {
      const blob = await png(canvas);
      cover ??= blob;
      files.push({ name: `${files.length + 1}-${id}.png`, data: new Uint8Array(await blob.arrayBuffer()) });
      onProgress(files.length / (stops.length + 1));
      signal.throwIfAborted();
    };
    await paint({ azimuth: ISO_AZIMUTH, elevation: ISO_ELEVATION, near: 0, stop: -1 });
    await add("cover");
    for (let i = 0; i < stops.length; i++) {
      await paint(tourAt(stops, settings, i * (settings.hold + settings.turn)));
      await check(i);
      await add(stops[i].id);
    }
    return done(zipStore(files), "zip", 0, cover);
  }

  const { format } = settings, frames = tourFrames(stops, settings, FPS[format]), last = frames[frames.length - 1], seconds = last.at + last.seconds;
  const { gifWriter, videoWriter } = await import("./clipWriters");
  const out = format === "gif" ? gifWriter(W, H) : await videoWriter(canvas, FPS.video);
  try {
    signal.throwIfAborted(); // cancelled while the encoder was starting
    for (const f of frames) {
      await paint(f.pose);
      if (f.pose.still) await check(f.pose.stop);
      await out.add(g, f.at, f.seconds);
      onProgress((f.at + f.seconds) / seconds);
      signal.throwIfAborted();
    }
    return done(await out.finish(), out.ext, seconds);
  } catch (e) {
    await out.cancel();
    throw e;
  }
}
