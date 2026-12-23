// Checking a printed piece: which of the design's directions a camera or a photo has read. Tested in checkPiece.test.ts.
import type { Design, Model } from "@/store";
import { payload } from "./solve";
import { TILE } from "./tile";

/** one QR code found in a picture */
export interface Read {
  text: string;
  /** seen from the back */
  mirrored: boolean;
  /** light modules on a dark ground */
  inverted: boolean;
}

export interface Target {
  /** stable name, used in the log file */
  key: string;
  /** untranslated name on the page */
  name: string;
  text: string;
}

export type Source = "camera" | "photo";

export interface Entry {
  at: string;
  /** the directions this content belongs to: several when they hold the same, none for a code of something else */
  directions: string[];
  mirrored: boolean;
  inverted: boolean;
  source: Source;
  /** camera: time since the start or the read before; photo: time to decode */
  ms: number;
}

/** a direction read only in mirror image still has to be read from its own side */
export type Status = "read" | "mirrored";

export interface Session {
  log: Entry[];
  seen: Record<string, Status>;
  /** codes that belong to no direction, so the camera reports each once */
  strangers: string[];
}

export const EMPTY: Session = { log: [], seen: {}, strangers: [] };
export const MAX_LOG = 200;

/** the codes the model on screen should show; walls, logos and empty views have none */
export function targets(model: Model, design: Design): Target[] {
  if (model === "tile")
    return ([["T", "top", "俯視"], ["N", "north", "北面"], ["E", "east", "東面"], ["S", "south", "南面"], ["W", "west", "西面"]] as const).map(([k, key, name]) => ({ key, name, text: TILE.links[k] }));
  return [["top", "上方"], ["front", "前方"], ["side", "側面"]]
    .slice(0, design.mode === "3qr" ? 3 : 2)
    .map(([key, name], i) => ({ key, name, text: payload(design, i) }))
    .filter((x) => x.text);
}

/** directions whose content another direction holds too: a read cannot tell them apart */
export const twins = (list: Target[]) => list.filter((a) => list.some((b) => b !== a && b.text === a.text));

/**
 * The session with these reads added. The camera sees the same code many times a second, so from it only news is
 * logged; every photo is. Returns the same object when there is nothing to add.
 */
export function record(s: Session, list: Target[], reads: Read[], source: Source, ms: number, at = new Date()): Session {
  const log = [...s.log], seen = { ...s.seen }, strangers = [...s.strangers];
  for (const r of reads) {
    const hit = list.filter((x) => x.text === r.text).map((x) => x.key), status: Status = r.mirrored ? "mirrored" : "read";
    const news = hit.length ? hit.some((k) => !seen[k] || (seen[k] === "mirrored" && status === "read")) : !strangers.includes(r.text);
    if (!news && source === "camera") continue;
    if (!hit.length && !strangers.includes(r.text)) strangers.push(r.text);
    for (const k of hit) if (seen[k] !== "read") seen[k] = status;
    log.push({ at: at.toISOString(), directions: hit, mirrored: r.mirrored, inverted: r.inverted, source, ms: Math.round(ms) });
  }
  return log.length === s.log.length ? s : { log: log.slice(-MAX_LOG), seen, strangers: strangers.slice(-MAX_LOG) };
}

/** the log as a file. It names directions, never contents: those can hold a Wi-Fi password or a phone number. */
export function logJson(s: Session, list: Target[], about: { model: Model; moduleMm: number }): string {
  const directions = Object.fromEntries(list.map((x) => [x.key, s.seen[x.key] ?? "not read"]));
  return JSON.stringify({ format: "tqr-check", v: 1, ...about, directions, timing: { camera: "ms since the camera started or the previous read", photo: "ms to decode" }, reads: s.log }, null, 1);
}

/** why the camera did not start, from the name of the browser's error */
export function cameraError(name: string): string {
  if (name === "NotAllowedError" || name === "SecurityError") return "沒有使用相機的權限。請在瀏覽器的網站設定裡允許相機，或改用照片。";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "這台裝置找不到相機，可以改用照片。";
  if (name === "NotReadableError" || name === "AbortError") return "相機打不開，可能正被其他程式使用。請關閉那個程式再試，或改用照片。";
  return "相機無法啟動，可以改用照片。";
}
