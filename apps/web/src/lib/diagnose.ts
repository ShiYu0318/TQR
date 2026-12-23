// Why a view failed its check, and which changes can help.
import TRI, { type Certificate, type Result, type Spec } from "@tqr/tri-core";
import type { Design } from "@/store";
import { prepare } from "./solve";

/** what a function module belongs to, by the solver's class number */
export const PATTERNS: Record<number, string> = { 1: "定位圖案", 2: "分隔框", 3: "時序線", 4: "校正圖案", 5: "格式資訊", 6: "固定深色格" };

export interface Fault {
  view: number;
  /** wrong function modules per class number */
  patterns: Record<number, number>;
  /** dark function modules no legal cube covers: every cell behind them falls on a light module of another view */
  blocked: number;
  /** those of them where that light module is always a function module too, so not even error correction can pay for it */
  impossible: number;
  /** some block has more wrong codewords than it can correct */
  overCap: boolean;
}

/** the three pictures the solver aims at, centre logos included; a wall is all dark */
function targets(spec: Spec): Uint8Array[] {
  const n = 17 + 4 * spec.version, { func } = TRI.structure(spec.version, spec.level ?? "H");
  const out = spec.qr.map((T, i) => {
    const o = spec.overlays?.[i];
    return o ? T.map((v, p) => (o.region[p] && !func[p] ? (o.pixels[p] ? 1 : 0) : v)) : T;
  });
  if (out.length < 3) out.push(spec.mode === "2qr_logo" ? spec.logo! : new Uint8Array(n * n).fill(1));
  return out;
}

/** per view, the dark function modules without a single cell that the other two views allow, and those beyond any help */
export function blockedModules(spec: Spec): { blocked: number; impossible: number }[] {
  const n = 17 + 4 * spec.version, { func } = TRI.structure(spec.version, spec.level ?? "H"), T = targets(spec);
  // light modules that must stay light whatever error correction is left
  const fixed = T.map((M, i) => (i < spec.qr.length ? M.map((v, p) => (func[p] && !v ? 1 : 0)) : new Uint8Array(n * n)));
  return spec.qr.map((_, view) => {
    let blocked = 0, impossible = 0;
    for (let p = 0; p < n * n; p++) {
      if (!func[p] || !T[view][p]) continue;
      const a = (p / n) | 0, b = p % n;
      let free = false, hope = false;
      for (let c = 0; c < n && !free; c++) {
        // the cell behind this module at depth c, as the other two views see it
        const [i, p1, j, p2] = view === 0 ? [1, a * n + c, 2, b * n + c] : view === 1 ? [0, a * n + c, 2, c * n + b] : [0, c * n + a, 1, c * n + b];
        free = !!(T[i][p1] && T[j][p2]);
        hope ||= !fixed[i][p1] && !fixed[j][p2];
      }
      if (free) continue;
      blocked++;
      if (!hope) impossible++;
    }
    return { blocked, impossible };
  });
}

/** the views that failed, with what is wrong in each */
export function diagnose(result: Result, spec: Spec): Fault[] {
  const failed = result.kinds.map((k, i) => (k === "qr" && !result.evals[i].ok ? i : -1)).filter((i) => i >= 0);
  if (!failed.length) return [];
  const { fclass } = TRI.structure(spec.version, spec.level ?? "H"), seen = TRI.project(result.V, result.n), stuck = blockedModules(spec);
  return failed.map((view) => {
    const patterns: Record<number, number> = {}, e = result.evals[view] as Certificate;
    spec.qr[view].forEach((v, p) => {
      if (fclass[p] && v !== seen[view][p]) patterns[fclass[p]] = (patterns[fclass[p]] ?? 0) + 1;
    });
    return { view, patterns, ...stuck[view], overCap: e.blockErrors.some((b, j) => b > e.cap[j]) };
  });
}

/** the next larger QR version (up to 10) in which every dark function module can be covered, or null */
export function nextCoverableVersion(design: Design, from: number): number | null {
  for (let version = from + 1; version <= 10; version++)
    try {
      if (blockedModules(prepare({ ...design, version }).spec).every((k) => !k.blocked)) return version;
    } catch {
      /* the centre logo does not fit this version */
    }
  return null;
}
