// Will it print? Typical limits of four processes, and the current model at its current size held against them.
import type { Result } from "@tqr/tri-core";
import { msg, type Message } from "@/i18n/message";
import { gridOf } from "./export/mesh";

export type ProcessId = "fdm04" | "fdm02" | "sla" | "powder";

/** typical starting values in mm; the data of the actual printer and material always wins */
export interface Process {
  name: string;
  /** thinnest strut or free-standing bar */
  strut: number;
  /** thinnest wall that leans on another one: a single line for FDM */
  wall: number;
  layer: number;
  /** narrowest gap that stays open */
  gap: number;
  /** largest build volume of a common machine */
  build: [number, number, number];
  /** prints two colours or materials in one piece, with the right machine */
  twoColour: boolean;
}

export const PROCESSES: Record<ProcessId, Process> = {
  fdm04: { name: "FDM，0.4 mm 噴嘴", strut: 0.8, wall: 0.4, layer: 0.2, gap: 0.4, build: [220, 220, 250], twoColour: true },
  fdm02: { name: "FDM，0.2 mm 噴嘴", strut: 0.4, wall: 0.2, layer: 0.1, gap: 0.2, build: [220, 220, 250], twoColour: true },
  sla: { name: "光固化樹脂（SLA）", strut: 0.5, wall: 0.4, layer: 0.05, gap: 0.5, build: [145, 145, 185], twoColour: false },
  powder: { name: "粉末燒結（SLS、MJF）", strut: 0.8, wall: 0.7, layer: 0.1, gap: 0.5, build: [165, 165, 300], twoColour: false },
};
export const PROCESS_IDS = Object.keys(PROCESSES) as ProcessId[];

/** how the model on screen is printed: remembered with the design, never seen by the solver */
export interface PrintSettings {
  process: ProcessId;
  /** a stand under the sculpture, with a groove for a light panel of this thickness (mm) behind the front view */
  stand: boolean;
  slot: boolean;
  panelMm: number;
  /** a clear block around loose cubes, with this much wall (mm) on every side */
  casing: boolean;
  casingMm: number;
}
export const DEFAULT_PRINT: PrintSettings = { process: "fdm04", stand: false, slot: false, panelMm: 5, casing: false, casingMm: 3 };
/** thickness of a light panel, in mm */
export const PANEL_MM = [1, 15] as const;
/** wall of the clear block, in mm */
export const CASING_MM = [1, 20] as const;

/** what the checks need to know about a model, whatever its size */
export interface Shape {
  kind: "sil" | "tile";
  /** width of the thinnest strut (sculpture) or wall skin (tile) as a share of a module; 0 when there is none */
  thin: number;
  /** the narrowest opening as a share of a module */
  gap: number;
  /** pairs of cubes that share an edge and nothing else */
  edges: number;
}

/** pairs of cubes joined only along an edge: nothing holds there, and no gap separates them either */
export function edgeContacts({ V, n }: Pick<Result, "V" | "n">): number {
  const step = [n * n, n, 1];
  let count = 0;
  for (let c = 0; c < V.length; c++) {
    if (!V[c]) continue;
    const at = [(c / (n * n)) | 0, ((c / n) | 0) % n, c % n];
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
      if (at[a] === n - 1) continue;
      const u = c + step[a];
      if (at[b] < n - 1 && V[u + step[b]] && !V[u] && !V[c + step[b]]) count++;
      if (at[b] > 0 && V[u - step[b]] && !V[u] && !V[c - step[b]]) count++;
    }
  }
  return count;
}

export function sculptureShape(r: Pick<Result, "V" | "E" | "n">, strutShare: number): Shape {
  const thin = r.E.length ? 1 / gridOf(strutShare, 1).k : 0; // as exported
  return { kind: "sil", thin, gap: 1 - thin, edges: edgeContacts(r) };
}

/** the tile's walls are two skins thick, one per colour, and a skin is one voxel (drawn at 5 mm per module) */
export function tileShape(vox: number): Shape {
  return { kind: "tile", thin: vox / 5, gap: 1 - (2 * vox) / 5, edges: 0 };
}

/** struts wider than this share of a module shade the light modules so much that simulated scans fail */
const READABLE = 0.25 + 1e-6;
const EPS = 1e-6;
const mm = (x: number) => +x.toFixed(2);

/** the smallest module (mm, in steps of 0.1) whose details all print; null when it is larger than the app offers */
export function smallestModule(shape: Shape, p: Process): number | null {
  const need = [p.gap / shape.gap, shape.thin ? (shape.kind === "tile" ? p.wall : p.strut) / shape.thin : 0, p.strut];
  const s = Math.max(1, Math.ceil(Math.max(...need) * 10 - EPS) / 10);
  return s <= 20 ? s : null;
}

/** does a box fit in the build volume, turned onto any of its faces */
export function fits(size: number[], build: number[]): boolean {
  const a = [...size].sort((x, y) => x - y), b = [...build].sort((x, y) => x - y);
  return a.every((x, i) => x <= b[i] + EPS);
}

export interface Check {
  id: string;
  ok: boolean;
  text: Message;
}

/** every check of the model at `moduleMm`; `size` is all of it in mm, with a stand or casing if it has one; `casingMm`: its wall */
export function printChecks(shape: Shape, p: Process, moduleMm: number, size: number[], casingMm = 0): Check[] {
  const out: Check[] = [], add = (id: string, ok: boolean, text: Message) => out.push({ id, ok, text });
  const thin = shape.thin * moduleMm, gap = shape.gap * moduleMm;
  if (shape.kind === "tile") {
    add("skin", thin >= p.wall - EPS, msg("牆面單色厚 {x} mm，至少要 {min} mm", { x: mm(thin), min: p.wall }));
    add("colour", p.twoColour, p.twoColour ? msg("需要能印兩種顏色的機器") : msg("這種製程通常一次只印一種顏色，蛋格需要深淺兩色"));
  } else {
    if (shape.thin) add("strut", thin >= p.strut - EPS, msg("細支架寬 {x} mm，至少要 {min} mm", { x: mm(thin), min: p.strut }));
    if (shape.thin > READABLE) add("shade", false, msg("支架佔一格的 {p}%：模擬讀碼時，超過 25% 就幾乎讀不到，請改細支架、放大模組", { p: Math.round(100 * shape.thin) }));
    add("cube", moduleMm >= p.strut - EPS, msg("格體邊長 {x} mm，至少要 {min} mm", { x: mm(moduleMm), min: p.strut }));
  }
  add("gap", gap >= p.gap - EPS, msg("最窄的空隙 {x} mm，至少要 {min} mm", { x: mm(gap), min: p.gap }));
  if (shape.kind === "sil")
    add("edges", !shape.edges, shape.edges ? msg("有 {count} 處格體只碰到稜邊：那裡不相連也沒有空隙，可能黏住也可能裂開，強度別算進去", { count: shape.edges }) : msg("沒有只碰到稜邊的格體"));
  if (casingMm) {
    add("casing", casingMm >= p.strut - EPS, msg("透明外殼壁厚 {x} mm，至少要 {min} mm", { x: mm(casingMm), min: p.strut }));
    add("clear", false, p.twoColour ? msg("需要能同時印透明和深色材料的機器；FDM 的透明線材印出來通常偏霧") : msg("這種製程通常一次只印一種材料，透明外殼需要多材料的機型"));
  }
  add("size", fits(size, p.build), msg("總尺寸 {s} mm，成型範圍 {b} mm", { s: size.map((x) => Math.round(x * 10) / 10).join(" × "), b: p.build.join(" × ") }));
  return out;
}
