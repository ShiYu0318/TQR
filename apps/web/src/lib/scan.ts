import * as Comlink from "comlink";
import type { ScanApi } from "@/workers/scan.worker";
import { useStudio } from "@/store";
import { captureScan } from "@/three/Scanner";
import { live } from "@/three/live";
import { readDistanceCm } from "@/three/geometry";
import { scanHint, type ScanHint } from "./scanHint";
import { spawnScanner } from "@/lib/spawn";

let worker: Comlink.Remote<ScanApi> | null = null;
let timer = 0;

function scanWorker() {
  worker ??= Comlink.wrap<ScanApi>(spawnScanner());
  return worker;
}

/** every QR code in a picture that is not of the 3D view (a camera frame, a photo); the picture is handed over */
export const readPicture = (image: ImageData, tries: [number, number][]) => scanWorker().read(Comlink.transfer(image, [image.data.buffer]), tries);

/** the QR code in one frame of an animation, or null; the picture is handed over */
export const readShot = (image: ImageData) => scanWorker().scan(Comlink.transfer(image, [image.data.buffer]), false);

/** why nothing of this model decodes here */
function hint(): ScanHint {
  const { model, camera, generatedWith, result, moduleMm } = useStudio.getState();
  return scanHint({
    model, azimuth: live.azimuth, elevation: live.elevation, distanceCm: camera.distanceCm,
    needCm: result ? readDistanceCm(result.n, moduleMm.sil) : 0,
    mode: generatedWith?.mode ?? "3qr",
    ok: result?.evals.map((e) => e.ok) ?? [],
  });
}

let running: Promise<unknown> = Promise.resolve();

/** read the current view and record what it decodes to */
export async function scanNow(quick = false): Promise<string | null> {
  // one scan at a time; a scan asked for meanwhile waits, then reads the view as it is now
  const turn = running.then(() => scanOnce(quick));
  running = turn.catch(() => null);
  return turn;
}

async function scanOnce(quick: boolean): Promise<string | null> {
  if (!captureScan) return null;
  const image = await captureScan();
  const text = await scanWorker().scan(Comlink.transfer(image, [image.data.buffer]), quick);
  const s = useStudio.getState();
  const links: Record<string, string | undefined> = s.model === "sil" ? { top: s.links[0], front: s.links[1], side: s.links[2] } : s.tile.model.links;
  const key = text ? (Object.keys(links).find((k) => links[k] === text) ?? null) : null;
  s.setScan({ ready: true, text, key, ...(text ? { reason: key ? "" : "不是這個模型的連結" } : hint()) });
  return text;
}

/** scan after `ms`; with `throttle` an already pending scan is kept (used while spinning) */
export function scheduleScan(ms: number, throttle = false) {
  if (throttle && timer) return;
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = 0;
    void scanNow(throttle);
  }, ms);
}
