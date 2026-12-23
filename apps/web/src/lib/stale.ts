// Is the sculpture on screen still the one the settings describe? Only what reaches the solver counts: the look, the
// strut width (drawn live) and settings the chosen mode or method ignores do not make a model out of date.
import type { Design } from "@/store";
import { payload } from "./solve";
import { qrVersion } from "./qr";

/** the settings the solver would get, reduced to what changes its answer */
function solved(d: Design): string {
  const views = d.mode === "3qr" ? 3 : 2, bridge = d.method.startsWith("bridge"), spends = bridge || d.method === "free";
  const texts = Array.from({ length: views }, (_, i) => payload(d, i));
  let version: number | string = d.version;
  if (!version)
    try {
      version = Math.max(...texts.map((x) => qrVersion(x, d.level)));
    } catch {
      version = "too long";
    }
  const s = d.sideLogo, c = d.centerLogo, on = c.views.filter((v) => v < views).sort();
  return JSON.stringify([
    d.mode, texts, d.level, version, d.method,
    bridge && d.relaxed,
    spends && d.budget,
    d.mode === "2qr_logo" && [s.kind, s.kind === "text" && s.text, s.badge, spends && s.budget],
    c.kind !== "none" && on.length > 0 && [c.kind, c.kind === "text" ? [c.text, c.font] : c.image, c.style, c.size, c.margin, c.dx, c.dy, on],
  ]);
}

/** true when generating again from `design` could give another sculpture than the one made from `generatedWith` */
export function isStale(design: Design, generatedWith: Design | null): boolean {
  return !!generatedWith && design !== generatedWith && solved(design) !== solved(generatedWith);
}
