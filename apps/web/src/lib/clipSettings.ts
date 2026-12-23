// Settings of the animations and pictures for social media (lib/clip.ts makes them).
export type ClipFormat = "video" | "gif" | "set";
export type Ratio = "1:1" | "4:5" | "9:16" | "16:9";

export interface ClipSettings {
  format: ClipFormat;
  ratio: Ratio;
  /** seconds in front of each code, and from one to the next */
  hold: number;
  turn: number;
  /** a line at the top, such as a call to scan */
  title: string;
  captions: boolean;
  logo: boolean;
  /** change to the black silhouette, which reads, while a code is held */
  silhouette: boolean;
}

export const DEFAULT_CLIP: ClipSettings = { format: "video", ratio: "1:1", hold: 2.5, turn: 1.5, title: "", captions: true, logo: true, silhouette: true };
export const HOLD_S = [1, 6] as const;
export const TURN_S = [0.8, 4] as const;
export const TITLE_MAX = 40;

const RATIO: Record<Ratio, [number, number]> = { "1:1": [1, 1], "4:5": [4, 5], "9:16": [9, 16], "16:9": [16, 9] };
export const RATIOS = Object.keys(RATIO) as Ratio[];

/** frame size in px: 1080 on the short side, half of that for a GIF, which grows quickly */
export function clipSize(format: ClipFormat, ratio: Ratio): [number, number] {
  const [a, b] = RATIO[ratio], unit = (format === "gif" ? 540 : 1080) / Math.min(a, b);
  return [Math.round((a * unit) / 2) * 2, Math.round((b * unit) / 2) * 2];
}

/** saved settings of any age or origin, made safe */
export function readClip(x: Partial<Record<keyof ClipSettings, unknown>> | undefined): ClipSettings {
  const d = DEFAULT_CLIP, num = (v: unknown, [lo, hi]: readonly [number, number], or: number) => (typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or);
  const flag = (v: unknown, or: boolean) => (typeof v === "boolean" ? v : or);
  return {
    format: x?.format === "gif" || x?.format === "set" ? x.format : d.format,
    ratio: RATIOS.includes(x?.ratio as Ratio) ? (x!.ratio as Ratio) : d.ratio,
    hold: num(x?.hold, HOLD_S, d.hold), turn: num(x?.turn, TURN_S, d.turn),
    title: typeof x?.title === "string" ? x.title.slice(0, TITLE_MAX) : d.title,
    captions: flag(x?.captions, d.captions), logo: flag(x?.logo, d.logo), silhouette: flag(x?.silhouette, d.silhouette),
  };
}
