// A stand that hides nothing. Each view must keep its modules and, as far as possible, the four light modules around them:
// - posts go up under cubes, only through places the front and side views already show dark;
// - a frame lies below the quiet zone of the front and side views and outside that of the top view, so the light from
//   below comes through its open middle;
// - what joins post and frame runs only under columns the top view already shows dark. It has to cross the light border
//   somewhere, so each post shows as a line half a module wide there. No module of a code changes.
// Everything is boxes in units of the plan's own grid, in the sculpture's axes (z up, z = 0 is its underside).
import type { Result } from "@tqr/tri-core";
import type { Part } from "./mesh";

/** light modules a QR code needs around it */
export const QUIET = 4;

export interface StandOptions {
  /** a groove behind the front view that holds a light panel */
  slot: boolean;
  /** thickness of that panel in mm */
  panelMm: number;
  /** which views (top, front, side) are codes and get a mark */
  views: boolean[];
}

export interface StandPlan {
  boxes: number[];
  /** mm per unit */
  scale: number;
  /** the boxes from this one on are the raised marks */
  marksFrom: number;
  /** columns (x, y) the posts stand under */
  posts: [number, number][];
  /** the light panel, not part of the print: just large enough to light the front view and its border */
  panel: number[] | null;
  /** corners of the stand's bounding box */
  lo: number[];
  hi: number[];
}

/** width of a post as a share of a module: wide enough to print, narrow enough that decoders look past it */
const POST = 0.5;
const UNIT = 0.3; // mm, the coarsest step of the stand's own dimensions

interface Post {
  x: number;
  y: number;
  /** underside of the cube it carries */
  z: number;
  /** direction of the way out to the frame */
  out: [number, number];
}

/**
 * How much a line leaving the picture at this row or column gets in a decoder's way: the finder squares are found by
 * their light and dark widths along the rows and columns through their middle.
 */
function disturbs(p: number, n: number): number {
  const at = p < 7 ? p : n - 1 - p;
  return at > 6 ? 0 : [0, 4, 20, 20, 20, 4, 0][at];
}

/** one post per quarter of the footprint, as close to its corner as the views allow */
export function findPosts({ n, V, E }: Pick<Result, "n" | "V" | "E">): Post[] {
  const front = new Uint8Array(n * n), side = new Uint8Array(n * n), top = new Uint8Array(n * n), strut = new Uint8Array(V.length);
  for (let c = 0; c < V.length; c++)
    if (V[c]) {
      const x = (c / (n * n)) | 0, y = ((c / n) | 0) % n, z = c % n;
      top[x * n + y] = front[x * n + z] = side[y * n + z] = 1;
    }
  for (const [a, b] of E) strut[a] = strut[b] = 1;
  const wayOut = (x: number, y: number): [number, number] | null => {
    let best: [number, number] | null = null, steps = Infinity;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      let k = 0;
      for (let a = x, b = y; a >= 0 && b >= 0 && a < n && b < n; a += dx, b += dy, k++) if (!top[a * n + b]) k = Infinity;
      if (k < steps) (steps = k), (best = [dx, dy]);
    }
    return best;
  };
  const best: (Post & { cost: number })[] = [];
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++) {
      if (!top[x * n + y]) continue;
      let z = 0;
      while (!V[(x * n + y) * n + z] && front[x * n + z] && side[y * n + z] && !strut[(x * n + y) * n + z]) z++;
      if (!V[(x * n + y) * n + z]) continue;
      const out = wayOut(x, y);
      if (!out) continue;
      const q = (2 * x >= n ? 2 : 0) + (2 * y >= n ? 1 : 0), cost = Math.min(x, n - 1 - x) + Math.min(y, n - 1 - y) + z + disturbs(x, n) + disturbs(y, n);
      if (!best[q] || cost < best[q].cost) best[q] = { x, y, z, out, cost };
    }
  return best.filter(Boolean);
}

// 5 x 7 letters and signs, drawn as the viewer reads them
const GLYPHS: Record<string, string[]> = {
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  S: ["#####", "#....", "#....", "#####", "....#", "....#", "#####"],
  // looking towards the sculpture, and looking straight down on it
  ahead: ["..#..", ".###.", "#####", "..#..", "..#..", "..#..", "..#.."],
  down: [".....", "#####", "#...#", "#.#.#", "#...#", "#####", "....."],
};

/**
 * The stand for a sculpture in one piece, or null when fewer than three posts find a place. `k`: units per module of the
 * sculpture's own grid; the stand's grid divides it, so both can be fused.
 */
export function planStand(r: Pick<Result, "n" | "V" | "E">, k: number, moduleMm: number, o: StandOptions): StandPlan | null {
  const posts = findPosts(r);
  if (posts.length < 3) return null;
  const K = k * Math.ceil(Math.max(5, moduleMm / UNIT) / k), scale = moduleMm / K, u = (mm: number) => Math.ceil(mm / scale - 1e-6);
  const N = r.n * K, Q = QUIET * K, boxes: number[] = [];
  const add = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
    boxes.push(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1));

  const bar = u(8), raised = u(0.8), zt = -Q - raised, zb = zt - (o.slot ? u(12) : Math.max(u(4), K));
  const lo = -Q - bar, hi = N + Q + bar; // outside of the frame
  add(lo, lo, zb, hi, -Q, zt);
  add(lo, N + Q, zb, hi, hi, zt);
  add(lo, -Q, zb, -Q, N + Q, zt);
  add(N + Q, -Q, zb, hi, N + Q, zt);
  let panel: number[] | null = null, back = hi;
  if (o.slot) {
    // floor, groove and outer rail; the groove is open at both ends, so the panel may be wider than the stand
    const groove = hi + u(o.panelMm + 0.4), floor = zb + u(2);
    back = groove + u(3);
    add(lo, hi, zb, hi, back, floor);
    add(lo, groove, zb, hi, back, zt);
    panel = [-Q, hi + u(0.2), floor, N + Q, hi + u(0.2) + Math.round(o.panelMm / scale), N + Q];
  }
  // posts and the bars to them are half a module wide, centred, and no thinner than 0.8 mm where a module allows it
  const wide = Math.min(K, Math.max(Math.round(K * POST), u(0.8))), in0 = (K - wide) >> 1, in1 = in0 + wide;
  for (const { x, y, z, out } of posts) {
    const [x0, x1, y0, y1] = [x * K + in0, x * K + in1, y * K + in0, y * K + in1], [dx, dy] = out;
    add(x0, y0, zb, x1, y1, z * K);
    if (dx) add(dx < 0 ? -Q : x0, y0, zb, dx < 0 ? x1 : N + Q, y1, zt);
    else add(x0, dy < 0 ? -Q : y0, zb, x1, dy < 0 ? y1 : N + Q, zt);
  }

  // marks on top of the frame, upright for whoever stands on that side: the front viewer at -y, the side viewer at +x,
  // which is where the codes are not mirrored; the groove is opposite the front viewer
  const px = Math.floor((bar - 1) / 7);
  const mark = (rows: string[], cx: number, cy: number, right: [number, number], up: [number, number]) => {
    rows.forEach((row, i) => {
      for (const m of row.matchAll(/#+/g)) {
        const a0 = Math.round((m.index - 2.5) * px), a1 = a0 + m[0].length * px, b1 = Math.round((3.5 - i) * px), b0 = b1 - px;
        add(cx + a0 * right[0] + b0 * up[0], cy + a0 * right[1] + b0 * up[1], zt, cx + a1 * right[0] + b1 * up[0], cy + a1 * right[1] + b1 * up[1], -Q);
      }
    });
  };
  const marksFrom = boxes.length / 6;
  const mid = Math.round(N / 2), near = lo + Math.round(bar / 2), far = N + Q + Math.round(bar / 2), gap = 4 * px;
  const pair = (letter: string, sign: string, along: number, right: [number, number], up: [number, number]) => {
    const at = (d: number): [number, number] => (right[0] ? [along + d * right[0], near] : [far, along + d * right[1]]);
    mark(GLYPHS[letter], ...at(-gap), right, up);
    mark(GLYPHS[sign], ...at(gap), right, up);
  };
  const front: [[number, number], [number, number]] = [[1, 0], [0, 1]], side: [[number, number], [number, number]] = [[0, 1], [-1, 0]];
  if (o.views[1]) pair("F", "ahead", mid, ...front);
  if (o.views[0]) pair("T", "down", lo + 7 * px, ...front); // the left end for the front viewer, who also reads the top view
  if (o.views[2]) pair("S", "ahead", mid, ...side);
  return { boxes, scale, marksFrom, posts: posts.map((p) => [p.x, p.y]), panel, lo: [lo, lo, zb], hi: [hi, back, Math.max(...posts.map((p) => p.z * K))] };
}

export const STAND_COLOUR = "#8a939c";

export const standPart = (plan: StandPlan): Part => ({ name: "stand", color: STAND_COLOUR, boxes: Int32Array.from(plan.boxes), scale: plan.scale });

/** the box around sculpture and stand (without the light panel), in mm */
export function standSize(plan: StandPlan, side: number): number[] {
  return plan.lo.map((a, i) => Math.max(plan.hi[i] * plan.scale, side) - Math.min(a * plan.scale, 0));
}
