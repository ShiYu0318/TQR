import { beforeEach, describe, expect, it } from "vitest";
import TRI, { type Result } from "@tqr/tri-core";
import { useStudio } from "@/store";
import { setLanguage } from "@/i18n";
import { solve, prepare } from "./solve";
import { SIDES, cardData, whatOpens } from "./useCard";

const s = () => useStudio.getState();
let made: { result: Result; links: string[] };
beforeEach(() => {
  setLanguage("zh");
  useStudio.setState(useStudio.getInitialState());
  s().setDesign({ method: "dust" }); // the quickest
  made ??= solve(s().design);
  s().setResult(made.result, made.links, s().design);
});

/** the silhouette as a viewer on this side sees it: rows down, columns to the right (print axes: x right, y back, z up) */
function seen(r: Result, side: readonly number[]): number[] {
  const up = side[2] ? [0, 1, 0] : [0, 0, 1], n = r.n;
  const right = [up[1] * side[2] - up[2] * side[1], up[2] * side[0] - up[0] * side[2], up[0] * side[1] - up[1] * side[0]];
  const at = (axis: number[], v: number) => axis.reduce((sum, a) => sum + (a > 0 ? v : a < 0 ? n - 1 - v : 0), 0);
  const out = new Array<number>(n * n).fill(0), p = [0, 0, 0];
  for (p[0] = 0; p[0] < n; p[0]++) for (p[1] = 0; p[1] < n; p[1]++) for (p[2] = 0; p[2] < n; p[2]++)
    if (r.V[(p[0] * n + p[1]) * n + p[2]]) {
      const c = at(right, p[right.findIndex(Boolean)]), row = n - 1 - at(up, p[up.findIndex(Boolean)]);
      out[row * n + c] = 1;
    }
  return out;
}
const turn = (m: number[], n: number) => m.map((_, i) => m[(n - 1 - (i % n)) * n + Math.floor(i / n)]);

describe("where to stand", () => {
  it("shows every code turned at most, never mirrored", () => {
    const { result } = made, { spec } = prepare(s().design), n = result.n;
    SIDES.forEach((side, i) => {
      const agree = (view: number[]) => {
        let m = view, best = 0;
        for (let k = 0; k < 4; k++, m = turn(m, n)) best = Math.max(best, m.filter((v, p) => v === spec.qr[i][p]).length / m.length);
        return best;
      };
      expect(agree(seen(result, side)), `view ${i}`).toBeGreaterThan(0.9);
      expect(agree(seen(result, side.map((v) => -v))), `back of view ${i}`).toBeLessThan(0.9);
    });
    expect(TRI.project(result.V, n)).toHaveLength(3);
  });
});

describe("the card", () => {
  it("gives the size, module, version and calculated distance of the model", () => {
    const d = cardData("  my piece ");
    expect(d.name).toBe("my piece");
    expect(d.facts.map((f) => f[1]).slice(0, 3)).toEqual(["8.7 × 8.7 × 8.7 cm", "3 mm", "版本 3（29×29 格）"]);
    expect(d.distance).toBe("6.0 m");
    expect(d.stands.map((x) => x.what)).toEqual(["https://s.gd/aaa1", "https://s.gd/bbb2", "https://s.gd/ccc3"]);
  });
  it("is refused for settings the model was not made from", () => {
    s().setContent(0, { type: "url", fields: { url: "https://other.example" } });
    expect(() => cardData("x")).toThrow(/重新生成/);
  });
  it("shows a short address with what it opens, and never a Wi-Fi password", () => {
    s().setDesign({ redirect: { on: true, base: "https://u.github.io/q" } });
    s().setContent(1, { type: "wifi", fields: { ssid: "Lab", pass: "hunter22" } });
    expect(whatOpens(s().design, 0)).toBe("https://u.github.io/q/a → https://s.gd/aaa1");
    expect(whatOpens(s().design, 1)).toContain("Lab");
    expect(whatOpens(s().design, 1)).not.toContain("hunter22");
  });
  it("describes the tile with its angles and no backlight", () => {
    s().setModel("tile");
    const d = cardData("tile");
    expect(d.stands).toHaveLength(5);
    expect(d.distance).toBe("約 30 cm");
    expect(d.use.join()).toMatch(/35° 到 55°/);
    expect(d.use.join()).toMatch(/模擬/);
  });
});
