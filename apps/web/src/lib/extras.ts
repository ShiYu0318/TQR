// The parts added to the sculpture for printing, for the model on screen. The preview, the checks and the files all use
// these, so they always agree.
import type { Result } from "@tqr/tri-core";
import { useStudio } from "@/store";
import { gridOf } from "./export/mesh";
import { planStand, type StandPlan } from "./export/stand";
import { bodies } from "./onePiece";
import type { PrintSettings } from "./print";

const pieces = new WeakMap<Result, number>();
/** separate bodies of a sculpture, counted once */
export function bodiesOf(r: Result): number {
  let k = pieces.get(r);
  if (k === undefined) pieces.set(r, (k = bodies(r)));
  return k;
}

/** the stand, when it is on and this sculpture can have one: only a sculpture in one piece can be held from below */
export function standFor(r: Result | null, strutShare: number, moduleMm: number, p: PrintSettings): StandPlan | null {
  if (!r || !p.stand || bodiesOf(r) !== 1) return null;
  return planStand(r, gridOf(strutShare, moduleMm).k, moduleMm, { slot: p.slot, panelMm: p.panelMm, views: r.kinds.map((k) => k === "qr") });
}

/** a clear casing is for loose cubes: struts already hold everything else together */
export const canCase = (r: Result) => !r.E.length && bodiesOf(r) > 1;

/** wall of the clear casing in mm, or 0 without one */
export const casingWall = (r: Result | null, p: PrintSettings) => (r && p.casing && canCase(r) ? p.casingMm : 0);

/** the added parts of the model on screen */
export function currentExtras() {
  const { result, design, moduleMm, print } = useStudio.getState();
  return { stand: standFor(result, design.strut / 100, moduleMm.sil, print), casingMm: casingWall(result, print) };
}
