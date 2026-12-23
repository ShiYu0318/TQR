import { describe, expect, it } from "vitest";
import { useStudio } from "@/store";
import { bodies } from "./onePiece";
import { solve } from "./solve";

const n = 4, at = (x: number, y: number, z: number) => (x * n + y) * n + z;
const cubes = (...cells: number[]) => {
  const V = new Uint8Array(n ** 3);
  cells.forEach((c) => (V[c] = 1));
  return V;
};
const count = (V: Uint8Array, E: [number, number][] = []) => bodies({ V, E, n });

describe("bodies", () => {
  it("joins cubes by faces only, and not across the edge of the grid", () => {
    expect(count(cubes())).toBe(0);
    expect(count(cubes(at(0, 0, 0), at(1, 0, 0), at(1, 1, 0), at(1, 1, 1)))).toBe(1);
    expect(count(cubes(at(0, 0, 0), at(1, 1, 0)))).toBe(2); // an edge
    expect(count(cubes(at(0, 0, 3), at(0, 1, 0)))).toBe(2); // neighbours in memory only
    expect(count(cubes(at(0, 3, 0), at(1, 0, 0)))).toBe(2);
  });
  it("follows struts, through empty cells too, and does not take their number for a proof", () => {
    const V = cubes(at(0, 0, 0), at(3, 0, 0), at(0, 3, 3));
    const chain: [number, number][] = [[at(0, 0, 0), at(1, 0, 0)], [at(1, 0, 0), at(2, 0, 0)], [at(2, 0, 0), at(3, 0, 0)]];
    expect(count(V, chain)).toBe(2); // the third cube is still loose
    expect(count(V, chain.slice(0, 2))).toBe(3);
    expect(count(cubes(at(0, 0, 0)), [[at(2, 2, 2), at(2, 2, 3)]])).toBe(2); // a strut in the air
  });
  it("agrees with the solver: one body with struts, its pieces without", () => {
    const design = useStudio.getInitialState().design;
    expect(bodies(solve({ ...design, method: "bridge+strut" }).result)).toBe(1);
    expect(bodies(solve({ ...design, method: "strut" }).result)).toBe(1);
    const dust = solve({ ...design, method: "dust" }).result;
    expect(bodies(dust)).toBe(dust.pieces);
    expect(dust.pieces).toBeGreaterThan(1);
  });
});
