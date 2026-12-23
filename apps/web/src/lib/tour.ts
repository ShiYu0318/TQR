// The camera path of animations and of the display mode: it faces each code in turn, waits there long enough to be
// scanned, and moves on. The path is a loop that starts with a pause, so the first frame already reads.
import type { Result } from "@tqr/tri-core";
import { SIL_AZIMUTH, TILE_TOP_AZIMUTH } from "@/three/live";
import { TILE_VIEWS, TILE_VIEW_NAMES, type TileData } from "./tile";

export interface Stop {
  /** file name part */
  id: string;
  /** what the direction is called (untranslated) */
  name: string;
  azimuth: number;
  elevation: number;
  /** the text its code holds */
  link: string;
}

/** the readable directions of the sculpture, in the order that needs the least turning; a wall or logo is no stop */
export function sculptureStops(result: Pick<Result, "kinds"> | null, links: string[]): Stop[] {
  const all: [number, Omit<Stop, "link">][] = [
    [1, { id: "front", name: "前方", azimuth: SIL_AZIMUTH.front, elevation: 0 }],
    [2, { id: "side", name: "側面", azimuth: SIL_AZIMUTH.side, elevation: 0 }],
    [0, { id: "top", name: "上方", azimuth: SIL_AZIMUTH.top, elevation: 90 }],
  ];
  return result ? all.filter(([i]) => result.kinds[i] === "qr" && links[i]).map(([i, s]) => ({ ...s, link: links[i] })) : [];
}

export function tileStops(tile: Pick<TileData, "links">): Stop[] {
  const at = { T: [TILE_TOP_AZIMUTH, 90], S: [180, 40], E: [90, 40], N: [0, 40], W: [270, 40] } as const;
  const id = { T: "top", N: "north", E: "east", S: "south", W: "west" } as const;
  return (["T", "S", "E", "N", "W"] as const)
    .filter((v) => TILE_VIEWS.includes(v))
    .map((v) => ({ id: id[v], name: TILE_VIEW_NAMES[v], azimuth: at[v][0], elevation: at[v][1], link: tile.links[v] }));
}

export interface Pace {
  /** seconds in front of each code, and seconds from one to the next */
  hold: number;
  turn: number;
}

export interface Pose {
  azimuth: number;
  elevation: number;
  /** 1 while a code is held still, falling to 0 half way to the next */
  near: number;
  /** the code being held or nearest, an index into the stops */
  stop: number;
  still: boolean;
}

export const tourSeconds = (stops: number, { hold, turn }: Pace) => stops * (hold + (stops > 1 ? turn : 0));

/** the shorter way round from a to b */
const shortest = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;
const ease = (u: number) => u * u * u * (u * (6 * u - 15) + 10);

export function tourAt(stops: Stop[], pace: Pace, seconds: number): Pose {
  const total = tourSeconds(stops.length, pace), leg = total / stops.length;
  const t = ((seconds % total) + total) % total, i = Math.min(stops.length - 1, Math.floor(t / leg + 1e-9)), a = stops[i];
  const within = t - i * leg;
  if (within < pace.hold - 1e-9 || stops.length === 1) return { azimuth: a.azimuth, elevation: a.elevation, near: 1, stop: i, still: true };
  const b = stops[(i + 1) % stops.length], e = ease(Math.min(1, (within - pace.hold) / pace.turn));
  return {
    azimuth: (a.azimuth + shortest(a.azimuth, b.azimuth) * e + 360) % 360,
    elevation: a.elevation + (b.elevation - a.elevation) * e,
    near: 1 - Math.sin(Math.PI * e),
    stop: e < 0.5 ? i : (i + 1) % stops.length,
    still: false,
  };
}

export interface Frame {
  /** seconds from the start, and how long the frame stays */
  at: number;
  seconds: number;
  pose: Pose;
}

/** the frames of one loop at `fps`: a pause is a single long frame, so its picture is drawn once */
export function tourFrames(stops: Stop[], pace: Pace, fps: number): Frame[] {
  const out: Frame[] = [], leg = tourSeconds(stops.length, pace) / stops.length;
  stops.forEach((_, i) => {
    out.push({ at: i * leg, seconds: pace.hold, pose: tourAt(stops, pace, i * leg) });
    if (stops.length < 2) return;
    const n = Math.max(1, Math.round(pace.turn * fps)), dt = pace.turn / n;
    // the ends of a turn look like the pauses beside it; its frames show the middle of their time
    for (let k = 0; k < n; k++) out.push({ at: i * leg + pace.hold + k * dt, seconds: dt, pose: tourAt(stops, pace, i * leg + pace.hold + (k + 0.5) * dt) });
  });
  return out;
}
