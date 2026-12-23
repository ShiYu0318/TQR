// What the three contents cost before anything is generated: QR version, printed size, solve time, scan distance.
import type { Design } from "@/store";
import { farDistanceCm } from "@/three/geometry";
import { msg, type Message } from "@/i18n/message";
import { payload } from "./solve";
import { byteCapacity, byteLength, qrVersion } from "./qr";
import { estimateSeconds } from "./estimate";

/** the largest version that still solves in a few seconds; past it the page advises shorter content */
export const COMFORTABLE_VERSION = 6;

export interface Budget {
  /** smallest version all filled views fit in, or null when one fits no QR code */
  needed: number | null;
  /** the version that will be used: the chosen one, unless the content needs more */
  version: number;
  sizeCm: number;
  seconds: number;
  distanceCm: number;
  /** the view with the longest content */
  longest: { view: number; bytes: number };
  /** what the longest content would have to shrink to (bytes) for a comfortable version, or null when fine as it is */
  target: number | null;
}

/** null until at least one view has content */
export function contentBudget(design: Design, moduleMm: number): Budget | null {
  const views = Array.from({ length: design.mode === "3qr" ? 3 : 2 }, (_, view) => ({ view, bytes: byteLength(payload(design, view)) }));
  const longest = views.reduce((a, b) => (b.bytes > a.bytes ? b : a));
  if (!longest.bytes) return null;
  let needed: number | null;
  try {
    needed = qrVersion(payload(design, longest.view), design.level);
  } catch {
    needed = null;
  }
  const version = Math.max(needed ?? 40, design.version), n = 17 + 4 * version;
  return {
    needed, version, longest,
    sizeCm: (n * moduleMm) / 10,
    seconds: estimateSeconds(version, design.method),
    distanceCm: farDistanceCm(n, moduleMm),
    target: (needed ?? 41) > COMFORTABLE_VERSION ? byteCapacity(COMFORTABLE_VERSION, design.level) : null,
  };
}

/** a rough time in words: seconds up to a minute, then minutes */
export function timeText(seconds: number): Message {
  if (seconds < 55) return msg("約 {s} 秒", { s: seconds < 10 ? Math.max(1, Math.round(seconds)) : Math.round(seconds / 5) * 5 });
  if (seconds < 1800) return msg("約 {m} 分鐘", { m: Math.round(seconds / 60) });
  return msg("超過半小時");
}
