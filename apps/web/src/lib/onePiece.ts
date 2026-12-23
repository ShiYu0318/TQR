// Does the sculpture hold together? Counted from what gets printed: cubes that share a face, and struts.
import type { Result } from "@tqr/tri-core";

/**
 * Number of separate bodies. Cubes touching along a face are one body; a strut joins the two cells it runs between,
 * and strut ends that meet in an empty cell are joined there. A strut attached to nothing counts as a body.
 */
export function bodies({ V, E, n }: Pick<Result, "V" | "E" | "n">): number {
  const N = n * n * n, parent = new Int32Array(N).fill(-1); // -1: nothing here
  const add = (c: number) => {
    if (parent[c] >= 0) return 0;
    parent[c] = c;
    return 1;
  };
  const find = (c: number) => {
    while (parent[c] !== c) c = parent[c] = parent[parent[c]];
    return c;
  };
  const join = (a: number, b: number) => {
    const ra = find(a), rb = find(b);
    if (ra === rb) return 0;
    parent[ra] = rb;
    return 1;
  };
  let count = 0;
  for (let c = 0; c < N; c++) if (V[c]) count += add(c);
  for (const [a, b] of E) count += add(a) + add(b);
  for (let c = 0; c < N; c++) {
    if (!V[c]) continue;
    if (c + n * n < N && V[c + n * n]) count -= join(c, c + n * n);
    if (((c / n) | 0) % n < n - 1 && V[c + n]) count -= join(c, c + n);
    if (c % n < n - 1 && V[c + 1]) count -= join(c, c + 1);
  }
  for (const [a, b] of E) count -= join(a, b);
  return count;
}
