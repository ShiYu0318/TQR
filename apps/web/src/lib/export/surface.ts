// The surface of a set of boxes, built directly on the lattice of their faces, so nothing depends on how a boolean
// library treats thousands of coplanar faces.
//
// Boxes that share a face are one solid. Boxes that share only an edge or a corner are not, and an edge with four faces
// is not printable, so every face is moved into the material by a hair (INSET): shared faces stay joined, edge contacts
// open by twice the hair, and the surface is closed with exactly two triangles on every edge.
//
// Along each axis the faces p0 < p1 < ... become the lines p0+e, p1-e, p1+e, p2-e, ...: cells alternate with slabs 2e
// thick around the faces. A slab is solid only where the cells on both sides are.

/** boxes as flat [x0, y0, z0, x1, y1, z1, ...] in grid units; they may touch or overlap */
export type Boxes = ArrayLike<number>;

export interface Surface {
  verts: Float32Array;
  tris: Uint32Array;
}

/** fills simple polygons (outer loops counterclockwise, holes clockwise); indices follow the points in order */
export type Triangulate = (loops: [number, number][][]) => ArrayLike<ArrayLike<number>>;

/** how far every face is moved into the material (mm): far below a printer's resolution, far above float32 steps */
export const INSET = 2e-3;

/** the sorted distinct face coordinates of the boxes along each axis, and the boxes as indices into them */
function lattice(boxes: Boxes) {
  const planes = [0, 1, 2].map((a) => {
    const s = new Set<number>();
    for (let i = a; i < boxes.length; i += 3) s.add(boxes[i]);
    return Float64Array.from(s).sort();
  });
  const at = planes.map((p) => new Map(Array.from(p, (x, i) => [x, i])));
  const cells = new Int32Array(boxes.length);
  for (let i = 0; i < boxes.length; i++) cells[i] = at[i % 3].get(boxes[i])!;
  return { planes, cells };
}

/** cells and slabs of one layer: out[(2i+1), (2j+1)] is cell (i, j), even indices are the slabs between cells */
function refine(M: Uint8Array, U: number, V: number, out: Uint8Array) {
  const W = 2 * V + 1;
  out.fill(0);
  for (let i = 0; i < U; i++)
    for (let j = 0; j < V; j++) {
      if (!M[i * V + j]) continue;
      const o = (2 * i + 1) * W + 2 * j + 1, u = i + 1 < U && M[(i + 1) * V + j], v = j + 1 < V && M[i * V + j + 1];
      out[o] = 1;
      if (u) out[o + W] = 1;
      if (v) out[o + 1] = 1;
      if (u && v && M[(i + 1) * V + j + 1]) out[o + W + 1] = 1;
    }
}

/** corner points of the region's outlines on the line grid, material on the left; diagonal cells are kept apart */
function outlines(R: Uint8Array, U: number, V: number): [number, number][][] {
  const at = (u: number, v: number) => u >= 0 && v >= 0 && u < U && v < V && R[u * V + v] === 1;
  const seen = new Uint8Array(R.length), loops: [number, number][][] = [];
  const DU = [0, 1, 0, -1], DV = [-1, 0, 1, 0]; // down, right, up, left: +1 turns left
  // the cell ahead of point (u, v) in direction d, on its left or right
  const ahead = (u: number, v: number, d: number, left: boolean) => {
    const s = (d + (left ? 1 : 3)) % 4, du = DU[d] + DU[s], dv = DV[d] + DV[s];
    return at(du > 0 ? u : u - 1, dv > 0 ? v : v - 1);
  };
  for (let u0 = 0; u0 < U; u0++)
    for (let v0 = 0; v0 < V; v0++) {
      if (!R[u0 * V + v0] || at(u0 - 1, v0) || seen[u0 * V + v0]) continue;
      const loop: [number, number][] = [];
      let u = u0, v = v0 + 1, d = 0;
      while (d !== 0 || !seen[u * V + v - 1]) {
        if (d === 0) seen[u * V + v - 1] = 1;
        u += DU[d];
        v += DV[d];
        const left = ahead(u, v, d, true);
        if (left && !ahead(u, v, d, false)) continue;
        loop.push([u, v]);
        d = (d + (left ? 3 : 1)) % 4;
      }
      loops.push(loop);
    }
  return loops;
}

/** height below which a triangle counts as flat (mm) */
const FLAT = 1e-5;

/**
 * A filling may contain a triangle whose three corners are on one line. Its long side is shared with another triangle:
 * turning that side to the middle corner replaces both with two real triangles and leaves the outline as it is.
 */
export function flipFlat(P: [number, number][], T: number[][]): number[][] {
  const len = (a: number, b: number) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]);
  /** which corner is the middle one of a flat triangle, or -1 */
  const middle = ([a, b, c]: number[]) => {
    const area2 = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
    const side = [len(b, c), len(c, a), len(a, b)], long = Math.max(...side);
    return area2 < FLAT * long ? side.indexOf(long) : -1;
  };
  let flat = T.filter((t) => middle(t) >= 0);
  for (let turns = 0; flat.length && turns < 10 * T.length; turns++) {
    const t = flat.pop()!, m = middle(t);
    if (m < 0) continue;
    const b = t[m], c = t[(m + 1) % 3], a = t[(m + 2) % 3]; // the long side runs from c to a
    const o = T.find((x) => x !== t && [0, 1, 2].some((k) => x[k] === a && x[(k + 1) % 3] === c));
    if (!o) continue; // the long side is on the outline
    const d = o.find((x) => x !== a && x !== c)!;
    t.splice(0, 3, a, b, d);
    o.splice(0, 3, b, c, d);
    flat = flat.filter((x) => x !== o).concat([t, o].filter((x) => middle(x) >= 0));
  }
  return T;
}

/** the closed surface of the boxes, scaled to mm */
export function boxSurface(boxes: Boxes, scale: number, triangulate: Triangulate, inset = INSET): Surface {
  const { planes, cells } = lattice(boxes), count = boxes.length / 6;
  // line l of an axis: 2i+1 lies just above face i, 2i+2 just below face i+1
  const line = planes.map((p) => Float64Array.from({ length: 2 * p.length }, (_, l) => (l % 2 ? p[(l - 1) / 2] * scale + inset : l ? p[l / 2] * scale - inset : 0)));
  const K = 2 * Math.max(...planes.map((p) => p.length)) + 1, ids = new Map<number, number>(), verts: number[] = [], tris: number[] = [];
  const vertex = (l: number[]) => {
    const key = (l[0] * K + l[1]) * K + l[2];
    let id = ids.get(key);
    if (id === undefined) {
      id = ids.size;
      ids.set(key, id);
      verts.push(line[0][l[0]], line[1][l[1]], line[2][l[2]]);
    }
    return id;
  };

  for (let w = 0; w < 3; w++) {
    const u = (w + 1) % 3, v = (w + 2) % 3, U = planes[u].length - 1, V = planes[v].length - 1, layers = planes[w].length - 1;
    if (count === 0) break;
    const starts: number[][] = Array.from({ length: layers }, () => []);
    for (let b = 0; b < count; b++) starts[cells[6 * b + w]].push(b);
    let active: number[] = [], below = new Uint8Array(U * V), above = new Uint8Array(U * V);
    const both = new Uint8Array(U * V), RU = 2 * U + 1, RV = 2 * V + 1;
    const solid = new Uint8Array(RU * RV), joined = new Uint8Array(RU * RV), l = [0, 0, 0];

    /** the faces where the layer `M` ends at line `at` because the slab next to it is empty */
    const cap = (M: Uint8Array, at: number, up: boolean) => {
      refine(M, U, V, solid);
      for (let i = 0; i < solid.length; i++) if (joined[i]) solid[i] = 0;
      const loops = outlines(solid, RU, RV);
      if (!loops.length) return;
      l[w] = at;
      const corner: number[] = [];
      for (const loop of loops)
        for (const [a, b] of loop) {
          l[u] = a;
          l[v] = b;
          corner.push(vertex(l));
        }
      const flat = loops.map((loop) => loop.map(([a, b]): [number, number] => [line[u][a], line[v][b]]));
      for (const t of flipFlat(flat.flat(), Array.from(triangulate(flat), (t) => [t[0], t[1], t[2]]))) {
        if (up) tris.push(corner[t[0]], corner[t[1]], corner[t[2]]);
        else tris.push(corner[t[0]], corner[t[2]], corner[t[1]]);
      }
    };

    for (let i = 0; i <= layers; i++) {
      above.fill(0);
      active = active.filter((b) => cells[6 * b + 3 + w] > i);
      if (i < layers) active.push(...starts[i]);
      for (const b of active)
        for (let a = cells[6 * b + u]; a < cells[6 * b + 3 + u]; a++) above.fill(1, a * V + cells[6 * b + v], a * V + cells[6 * b + 3 + v]);
      for (let j = 0; j < both.length; j++) both[j] = below[j] & above[j];
      refine(both, U, V, joined);
      if (i > 0) cap(below, 2 * i, true);
      if (i < layers) cap(above, 2 * i + 1, false);
      [below, above] = [above, below];
    }
  }
  return { verts: Float32Array.from(verts), tris: Uint32Array.from(tris) };
}
