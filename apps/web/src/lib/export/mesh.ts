// Printable meshes: cubes and struts as boxes → closed surface of the boxes (surface.ts). manifold (WebAssembly, loaded on
// first use) fills the flat faces and counts the solids in the finished mesh.
import type { Result } from "@tqr/tri-core";
import { LibraryError } from "./errors";
import { boxSurface, type Boxes, type Triangulate } from "./surface";

export interface Mesh {
  verts: Float32Array;
  tris: Uint32Array;
  /** every edge has exactly two faces, running in opposite directions */
  closed: boolean;
  /** separate solids: boxes sharing a face are joined, boxes sharing only an edge or corner are not */
  pieces: number;
}

export interface Part {
  name: string;
  color: string;
  boxes: Int32Array;
  /** mm per grid unit */
  scale: number;
}

/** the cubes of a sculpture on a grid of k units per module, one box per run along z; `keep` filters cubes */
export function cubeBoxes(r: Pick<Result, "n" | "V">, k: number, keep: (cell: number) => boolean = () => true): number[] {
  const { n, V } = r, out: number[] = [], on = (c: number) => V[c] && keep(c);
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++)
      for (let z = 0, row = (x * n + y) * n; z < n; z++) {
        if (!on(row + z)) continue;
        const z0 = z;
        while (z + 1 < n && on(row + z + 1)) z++;
        out.push(x * k, y * k, z0 * k, (x + 1) * k, (y + 1) * k, (z + 1) * k);
      }
  return out;
}

/** struts one grid unit wide on module-corner lines */
export function strutBoxes(r: Pick<Result, "n" | "E">, k: number): number[] {
  const n = r.n, corner = (c: number) => [Math.floor(c / (n * n)) * k, (Math.floor(c / n) % n) * k, (c % n) * k];
  return (r.E ?? []).flatMap(([u, v]) => {
    const p = corner(u), q = corner(v);
    return [...p.map((x, i) => Math.min(x, q[i])), ...p.map((x, i) => Math.max(x, q[i]) + 1)];
  });
}

/** closed as an STL reader sees it: vertices merged at their float32 positions, then every edge has two opposite faces */
export function isClosed(verts: ArrayLike<number>, tris: ArrayLike<number>): boolean {
  const map = new Map<string, number>(), id = new Uint32Array(verts.length / 3);
  for (let i = 0; i < id.length; i++) {
    const key = Math.fround(verts[3 * i]) + "," + Math.fround(verts[3 * i + 1]) + "," + Math.fround(verts[3 * i + 2]);
    let j = map.get(key);
    if (j === undefined) map.set(key, (j = map.size));
    id[i] = j;
  }
  const edges = new Set<number>(), M = map.size;
  for (let i = 0; i < tris.length; i += 3)
    for (let s = 0; s < 3; s++) {
      const a = id[tris[i + s]], b = id[tris[i + ((s + 1) % 3)]], key = a * M + b;
      if (a === b || edges.has(key)) return false;
      edges.add(key);
    }
  for (const key of edges) if (!edges.has((key % M) * M + Math.floor(key / M))) return false;
  return edges.size > 0;
}

// ---- manifold (WebAssembly), loaded on first use
let wasmUrl: string | undefined;
/** where the browser build finds manifold.wasm (Node finds it next to the module on its own) */
export function setManifoldWasm(url: string) {
  wasmUrl = url;
}
interface ManifoldObject {
  decompose(): ManifoldObject[];
  volume(): number;
  delete(): void;
}
interface ManifoldLib {
  Manifold: new (mesh: object) => ManifoldObject;
  Mesh: new (options: { numProp: number; vertProperties: Float32Array; triVerts: Uint32Array }) => object;
  triangulate: Triangulate;
}
let lib: Promise<ManifoldLib> | null = null;
async function loadManifold(): Promise<ManifoldLib> {
  try {
    const { default: Module } = await import("manifold-3d");
    const wasm = await Module(wasmUrl ? { locateFile: () => wasmUrl! } : undefined);
    wasm.setup();
    return wasm as unknown as ManifoldLib;
  } catch (e) {
    lib = null; // the next export tries again
    throw new LibraryError((e as Error)?.message ?? String(e));
  }
}
const manifoldLib = () => (lib ??= loadManifold());

/** the boxes (grid units × scale mm) as one closed mesh */
export async function buildMesh(boxes: Boxes, scale: number): Promise<Mesh> {
  const { Manifold, Mesh, triangulate } = await manifoldLib();
  const { verts, tris } = boxSurface(boxes, scale, triangulate), closed = isClosed(verts, tris);
  let pieces = 0;
  if (closed) {
    const solid = new Manifold(new Mesh({ numProp: 3, vertProperties: verts, triVerts: tris })), parts = solid.decompose();
    // the wall of an enclosed cavity comes out as a part of negative volume
    pieces = parts.filter((p) => p.volume() > 0).length;
    for (const p of [solid, ...parts]) p.delete();
  }
  return { verts, tris, closed, pieces };
}

/** the fine grid of an exported sculpture: struts are one unit wide, so their real width is moduleMm / k */
export function gridOf(strutWidth: number, moduleMm: number) {
  const k = Math.max(2, Math.round(1 / strutWidth));
  return { k, scale: moduleMm / k };
}

/**
 * The sculpture as printable parts: the body (cubes + struts) and, as a second part, the cubes under the finder
 * squares, so a two-material printer can give the finders their own colour. Strut width sets the fine grid: k = 1/width.
 */
export function sculptureParts(r: Result, strutWidth: number, moduleMm: number, finder: Set<number>, colors: { model: string; finder: string }): Part[] {
  const { k, scale } = gridOf(strutWidth, moduleMm);
  const body = cubeBoxes(r, k, (c) => !finder.has(c)).concat(strutBoxes(r, k));
  const parts: Part[] = [{ name: "body", color: colors.model, boxes: Int32Array.from(body), scale }];
  if (finder.size) parts.push({ name: "finder", color: colors.finder, boxes: Int32Array.from(cubeBoxes(r, k, (c) => finder.has(c))), scale });
  return parts;
}

/** the egg-crate tile's two filaments (box lists in voxels, drawn at 5 mm per module) */
export function tileParts(tile: { vox: number; white: ArrayLike<number>; black: ArrayLike<number> }, moduleMm: number, colors: { dark: string; light: string }): Part[] {
  const scale = (tile.vox * moduleMm) / 5;
  return [
    { name: "light", color: colors.light, boxes: Int32Array.from(tile.white), scale },
    { name: "dark", color: colors.dark, boxes: Int32Array.from(tile.black), scale },
  ];
}
