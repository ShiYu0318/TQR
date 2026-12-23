// A clear block around loose cubes, as the second part of a 3MF: the block with every cube cut out of it. Both parts come
// from the same boxes, and the surface builder moves each face a hair into its own material, so they never overlap.
import type { Result } from "@tqr/tri-core";
import type { Part } from "./mesh";

const STEP = 0.1; // mm, how finely the wall can be set

/** the block's boxes: the wall on all six sides, and the empty cells inside in runs along z */
export function casingBoxes({ n, V }: Pick<Result, "n" | "V">, k: number, wall: number): number[] {
  const N = n * k, a = -wall, b = N + wall;
  const out = [a, a, a, b, b, 0, a, a, N, b, b, b, a, a, 0, b, 0, N, a, N, 0, b, b, N, a, 0, 0, 0, N, N, N, 0, 0, b, N, N];
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++)
      for (let z = 0, row = (x * n + y) * n; z < n; z++) {
        if (V[row + z]) continue;
        const z0 = z;
        while (z + 1 < n && !V[row + z + 1]) z++;
        out.push(x * k, y * k, z0 * k, (x + 1) * k, (y + 1) * k, (z + 1) * k);
      }
  return out;
}

export const CASING_COLOUR = "#dcebf5";

/** the clear part for a sculpture of loose cubes (without struts), with at least `wallMm` around them */
export function casingPart(r: Pick<Result, "n" | "V">, moduleMm: number, wallMm: number): Part {
  const k = Math.ceil(moduleMm / STEP), scale = moduleMm / k, wall = Math.max(1, Math.ceil(wallMm / scale - 1e-6));
  return { name: "casing", color: CASING_COLOUR, boxes: Int32Array.from(casingBoxes(r, k, wall)), scale };
}
