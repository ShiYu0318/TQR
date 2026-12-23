// The stand must hold the sculpture without changing what any view reads: checked on finished meshes with a real decoder.
import { beforeAll, describe, expect, it } from "vitest";
import TRI, { type Method, type Mode, type Result } from "@tqr/tri-core";
import { qrMatrix } from "@/lib/qr";
import { buildFile } from "./job";
import { buildMesh, gridOf, isClosed, sculptureParts, type Part } from "./mesh";
import { fuse } from "./parts";
import { QUIET, findPosts, planStand, standPart, standSize } from "./stand";
import { loadDecoder, read, silhouetteOf } from "./project.testkit";

const links = ["https://s.gd/aaa1", "https://s.gd/bbb2", "https://s.gd/ccc3"];
function sculpture(version: number, method: Method, mode: Mode = "3qr"): Result {
  return TRI.generate({ qr: links.slice(0, mode === "3qr" ? 3 : 2).map((l) => qrMatrix(l, version, "H")), version, level: "H", mode, method });
}
const colours = { model: "#000000", finder: "#000000" };
const body = (r: Result, strut: number, mm: number) => sculptureParts(r, strut, mm, new Set(), colours);

/** volume shared by two box lists, each measured in mm */
function overlap(a: Part, b: Part) {
  let v = 0;
  for (let i = 0; i < a.boxes.length; i += 6)
    for (let j = 0; j < b.boxes.length; j += 6)
      v += [0, 1, 2].reduce((s, k) => s * Math.max(0, Math.min(a.boxes[i + 3 + k] * a.scale, b.boxes[j + 3 + k] * b.scale) - Math.max(a.boxes[i + k] * a.scale, b.boxes[j + k] * b.scale) - 1e-9), 1);
  return v;
}

describe("stand", () => {
  beforeAll(loadDecoder);
  it.each([
    [3, "bridge+strut", "3qr", 3, 0.2, false],
    [3, "strut", "3qr", 1.5, 0.2, true],
    [4, "bridge+strut", "2qr_wall", 4, 0.15, true],
  ] as const)("version %i, %s, %s at %d mm: every view still reads and no module changes", async (version, method, mode, mm, strut, slot) => {
    const r = sculpture(version, method, mode), views = r.kinds.map((k) => k === "qr"), parts = body(r, strut, mm);
    const plan = planStand(r, gridOf(strut, mm).k, mm, { slot, panelMm: 5, views })!;
    expect(plan.posts.length).toBeGreaterThanOrEqual(3);
    const stand = standPart(plan), whole = fuse([...parts, stand]);
    const [bare, held] = [await buildMesh(parts[0].boxes, parts[0].scale), await buildMesh(whole.boxes, whole.scale)];
    expect(held).toMatchObject({ closed: true, pieces: 1 });
    expect(overlap(parts[0], stand)).toBe(0);
    const px = 5, n = r.n;
    for (let view = 0; view < 3; view++) {
      const before = silhouetteOf(bare, view, n * mm, mm, px), after = silhouetteOf(held, view, n * mm, mm, px);
      const pixel = (p: typeof before, x: number, y: number) => p.dark[(p.at[1] + y) * p.w + p.at[0] + x];
      let changed = 0, border = 0;
      for (let y = -QUIET * px; y < (n + QUIET) * px; y++)
        for (let x = -QUIET * px; x < (n + QUIET) * px; x++) {
          const inside = x >= 0 && y >= 0 && x < n * px && y < n * px;
          if (inside) changed += +(pixel(before, x, y) !== pixel(after, x, y));
          else border += pixel(after, x, y);
        }
      expect(changed).toBe(0);
      // only the posts show in the light border, at most 0.6 modules wide each
      expect(border / px ** 2).toBeLessThanOrEqual(plan.posts.length * QUIET * 0.6);
      if (views[view]) expect(await read(after), `view ${view}`).toBe(links[view]);
    }
  }, 60_000);

  it("is one closed solid of its own in a 3MF, with the size the panel shows", async () => {
    const r = sculpture(3, "strut"), plan = planStand(r, 5, 3, { slot: true, panelMm: 5, views: [true, true, true] })!;
    const m = await buildMesh(plan.boxes, plan.scale);
    expect(m).toMatchObject({ closed: true, pieces: 1 });
    expect(isClosed(m.verts, m.tris)).toBe(true);
    const span = (v: Float32Array) => [0, 1, 2].map((k) => v.filter((_, i) => i % 3 === k).reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [0, 0]));
    const whole = fuse([...body(r, 0.2, 3), standPart(plan)]), all = span((await buildMesh(whole.boxes, whole.scale)).verts);
    standSize(plan, r.n * 3).forEach((s, k) => expect(Math.abs(all[k][1] - all[k][0] - s)).toBeLessThan(0.01));
    expect((await buildFile("3mf", [...body(r, 0.2, 3), standPart(plan)])).pieces).toEqual([1, 1]);
    expect((await buildFile("stl", [...body(r, 0.2, 3), standPart(plan)])).pieces).toEqual([1]);
  }, 60_000);

  it("the groove takes the panel, and the panel stays out of the other views' light border", () => {
    const r = sculpture(3, "strut");
    for (const [mm, panelMm] of [[1, 1], [3, 5], [8, 15]]) {
      const { panel, scale, boxes } = planStand(r, 5, mm, { slot: true, panelMm, views: [true, true, true] })!;
      expect((panel![4] - panel![1]) * scale).toBeCloseTo(panelMm, 0);
      expect(panel![4] * scale).toBeLessThanOrEqual(-QUIET * mm);
      for (let i = 0; i < boxes.length; i += 6) expect([0, 1, 2].every((k) => boxes[i + k] < panel![3 + k] && boxes[i + 3 + k] > panel![k])).toBe(false);
    }
  });

  it("stands clear of the middle of the finder squares wherever it can", () => {
    for (const method of ["strut", "bridge+strut"] as const) {
      const r = sculpture(3, method);
      for (const p of findPosts(r)) for (const at of [p.x, p.y]) expect([2, 3, 4]).not.toContain(Math.min(at, r.n - 1 - at));
    }
  });

  it("asks for three places to stand", () => {
    const V = new Uint8Array(27);
    V[0] = 1;
    expect(planStand({ n: 3, V, E: [] }, 5, 3, { slot: false, panelMm: 5, views: [true, true, true] })).toBeNull();
  });
});
