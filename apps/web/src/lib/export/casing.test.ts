// The clear block and the cubes in it: both closed, no shared volume, and nothing left empty between them.
import { describe, expect, it } from "vitest";
import TRI from "@tqr/tri-core";
import { qrMatrix } from "@/lib/qr";
import { casingBoxes, casingPart } from "./casing";
import { buildFile } from "./job";
import { buildMesh, sculptureParts, type Mesh } from "./mesh";

const volume = ({ verts: v, tris: t }: Pick<Mesh, "verts" | "tris">) => {
  let s = 0;
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [3 * t[i], 3 * t[i + 1], 3 * t[i + 2]];
    s += v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c]);
  }
  return s / 6;
};

describe("clear casing", () => {
  it("fills the block around the cubes exactly once", () => {
    const n = 4, V = Uint8Array.from({ length: 64 }, (_, i) => +((i * 7) % 5 < 2)), k = 2, wall = 3, M = n * k + 2 * wall;
    const cover = new Uint8Array(M ** 3), boxes = casingBoxes({ n, V }, k, wall);
    for (let i = 0; i < boxes.length; i += 6)
      for (let x = boxes[i]; x < boxes[i + 3]; x++) for (let y = boxes[i + 1]; y < boxes[i + 4]; y++) for (let z = boxes[i + 2]; z < boxes[i + 5]; z++) cover[((x + wall) * M + y + wall) * M + z + wall]++;
    for (let x = 0; x < M; x++)
      for (let y = 0; y < M; y++)
        for (let z = 0; z < M; z++) {
          const cell = [x, y, z].map((p) => Math.floor((p - wall) / k)), inside = cell.every((c) => c >= 0 && c < n);
          expect(cover[(x * M + y) * M + z]).toBe(inside && V[(cell[0] * n + cell[1]) * n + cell[2]] ? 0 : 1);
        }
  });

  it.each([[3, 3], [1.5, 2], [2.7, 1]])("loose cubes at %d mm in a %d mm wall: two closed parts that share nothing", async (mm, wall) => {
    const qr = ["a", "b", "c"].map((x) => qrMatrix("https://s.gd/" + x, 2, "H"));
    const r = TRI.generate({ qr, version: 2, level: "H", mode: "3qr", method: "free" });
    const [cubes] = sculptureParts(r, 0.2, mm, new Set(), { model: "#000000", finder: "#000000" }), casing = casingPart(r, mm, wall);
    const a = await buildMesh(cubes.boxes, cubes.scale), b = await buildMesh(casing.boxes, casing.scale);
    expect([a.closed, b.closed]).toEqual([true, true]);
    // the boxes are disjoint (above) and every face moves into its own material, so the volumes add up to just under the block
    const block = (r.n * mm + 2 * wall) ** 3, sum = volume(a) + volume(b);
    expect(volume(a)).toBeGreaterThan(0);
    expect(sum).toBeLessThan(block);
    expect(sum / block).toBeGreaterThan(0.99);
    const sorted = [...b.verts].sort((x, y) => x - y);
    expect(sorted[0]).toBeCloseTo(-wall, 1);
    expect(sorted[sorted.length - 1]).toBeCloseTo(r.n * mm + wall, 1);
    const file = await buildFile("3mf", [cubes, casing]);
    expect(file.closed).toBe(true);
    expect(file.pieces).toHaveLength(2);
  }, 60_000);
});
