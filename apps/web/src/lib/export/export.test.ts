// Export building blocks on small shapes, the file writers, the silhouette SVG, and real meshes built with manifold for
// small shapes and generated sculptures.
import { describe, expect, it } from "vitest";
import { buildMesh, cubeBoxes, isClosed, sculptureParts, strutBoxes } from "./mesh";
import { qrMatrix } from "@/lib/qr";
import TRI, { type Result } from "@tqr/tri-core";
import { crc32, stlBinary, zipStore } from "./formats";
import { silhouetteImage, silhouetteSvg } from "./twoD";

// an L-shaped plate with a missing corner cube, and a separate post, in a 6×6×6 grid
const N = 6, idx = (x: number, y: number, z: number) => (x * N + y) * N + z;
const cubes = new Uint8Array(N * N * N);
for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) if (x < 2 || y < 2) cubes[idx(x, y, 0)] = cubes[idx(x, y, 1)] = 1;
cubes[idx(0, 0, 0)] = 0;
for (let z = 0; z < 6; z++) cubes[idx(5, 5, z)] = 1;

/** how many boxes cover each grid unit of an M×M×M grid */
function cover(boxes: ArrayLike<number>, M: number) {
  const out = new Uint8Array(M * M * M);
  for (let i = 0; i < boxes.length; i += 6)
    for (let a = boxes[i]; a < boxes[i + 3]; a++) for (let b = boxes[i + 1]; b < boxes[i + 4]; b++) for (let c = boxes[i + 2]; c < boxes[i + 5]; c++) out[(a * M + b) * M + c]++;
  return out;
}

describe("mesh building blocks", () => {
  it("cube boxes cover exactly the cubes, one box per run", () => {
    const boxes = cubeBoxes({ n: N, V: cubes }, 1);
    expect(cover(boxes, N)).toEqual(cubes);
    expect(boxes.slice(-6)).toEqual([5, 5, 0, 6, 6, 6]);
    expect(cubeBoxes({ n: N, V: cubes }, 5, (c) => c === idx(5, 5, 3))).toEqual([25, 25, 15, 30, 30, 20]);
  });
  it("a strut is one unit wide and ends on both module corners", () => {
    expect(strutBoxes({ n: N, E: [[idx(1, 2, 3), idx(1, 3, 3)]] }, 5)).toEqual([5, 10, 15, 6, 16, 16]);
  });
  it("the box list grows with the cubes, not with the grid", () => {
    const V = new Uint8Array(100 ** 3);
    V[0] = V[V.length - 1] = 1;
    const [body] = sculptureParts({ n: 100, V, E: [] as [number, number][] } as Result, 0.1, 3, new Set(), { model: "#000000", finder: "#000000" });
    expect(body.boxes.length).toBe(12);
  });
  it("closed means two opposite faces on every edge at float32 positions", () => {
    const P = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], T = [0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3];
    expect(isClosed(P, T)).toBe(true);
    // one corner stored twice, equal once rounded to float32
    expect(isClosed([...P, 1 + 1e-12, 0, 0], [0, 2, 4, ...T.slice(3)])).toBe(true);
    expect(isClosed(P, T.slice(3))).toBe(false);
    expect(isClosed(P, [0, 1, 2, ...T.slice(3)])).toBe(false);
  });
});

describe("silhouettes", () => {
  it("the top view is drawn as seen from the top preset", () => {
    // n = 2 and a single voxel at x = 0, y = 1: top pixel (0, 1) lands at screen (x = 0, y = 0)
    const V = new Uint8Array(8);
    V[(0 * 2 + 1) * 2 + 0] = 1;
    const { n, S } = silhouetteImage({ n: 2, V }, 0);
    expect(n).toBe(2);
    expect(Array.from(S)).toEqual([1, 0, 0, 0]);
  });
  it("svg has a quiet zone and one rect per run", () => {
    const svg = silhouetteSvg(3, Uint8Array.from([1, 1, 0, 0, 0, 0, 1, 0, 1]), 4);
    expect(svg).toContain('viewBox="0 0 11 11"');
    expect(svg.match(/<rect x=/g)!.length).toBe(3);
    expect(svg).toContain('<rect x="4" y="4" width="2" height="1"/>');
  });
});

describe("file writers", () => {
  it("crc32 of a known string", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("zip holds its files uncompressed with valid headers", async () => {
    const data = new TextEncoder().encode("hello"), zip = new Uint8Array(await zipStore([{ name: "a.txt", data }]).arrayBuffer());
    const dv = new DataView(zip.buffer);
    expect(dv.getUint32(0, true)).toBe(0x04034b50);
    expect(dv.getUint32(14, true)).toBe(crc32(data));
    expect(new TextDecoder().decode(zip.slice(35, 40))).toBe("hello");
    const end = zip.length - 22;
    expect(dv.getUint32(end, true)).toBe(0x06054b50);
    expect(dv.getUint16(end + 10, true)).toBe(1);
    expect(dv.getUint32(dv.getUint32(end + 16, true), true)).toBe(0x02014b50);
  });
  it("binary stl stores the triangle count and unit normals", async () => {
    const mesh = { verts: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), tris: Uint32Array.from([0, 1, 2]) };
    const buf = await stlBinary(mesh).arrayBuffer(), dv = new DataView(buf);
    expect(buf.byteLength).toBe(84 + 50);
    expect(dv.getUint32(80, true)).toBe(1);
    expect([0, 1, 2].map((i) => dv.getFloat32(84 + 4 * i, true))).toEqual([0, 0, 1]);
  });
});

describe("printable meshes (WebAssembly)", () => {
  it("two boxes sharing a face fuse into one closed piece", async () => {
    const m = await buildMesh([0, 0, 0, 1, 1, 1, 1, 0, 0, 2, 1, 1], 3);
    expect(m.closed).toBe(true);
    expect(m.pieces).toBe(1);
    expect(m.tris.length / 3).toBe(12);
  });
  it("boxes sharing only an edge or a corner stay apart and closed", async () => {
    for (const second of [[1, 1, 0, 2, 2, 1], [1, 1, 1, 2, 2, 2]]) {
      const m = await buildMesh([0, 0, 0, 1, 1, 1, ...second], 3);
      expect(m.closed).toBe(true);
      expect(m.pieces).toBe(2);
    }
  });
  it("an enclosed cavity is not a second solid", async () => {
    const cells = Array.from({ length: 27 }, (_, i) => [(i / 9) | 0, ((i / 3) | 0) % 3, i % 3]).filter((c) => c.join() !== "1,1,1");
    const m = await buildMesh(cells.flatMap(([x, y, z]) => [x, y, z, x + 1, y + 1, z + 1]), 3);
    expect(m.closed).toBe(true);
    expect(m.pieces).toBe(1);
    expect(m.tris.length / 3).toBe(24);
  });
  it("the test shape comes out closed, in two pieces", async () => {
    const m = await buildMesh(cubeBoxes({ n: N, V: cubes }, 1), 2);
    expect(m.closed).toBe(true);
    expect(m.pieces).toBe(2);
  });
  it("random voxels in every arrangement of touching corners stay closed", async () => {
    let seed = 1;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let k = 0; k < 60; k++) {
      const V = Uint8Array.from({ length: 216 }, () => +(random() < 0.2 + 0.6 * (k / 60)));
      const m = await buildMesh(cubeBoxes({ n: 6, V }, 1), 3);
      expect(m.closed).toBe(true);
      expect(m.pieces).toBe(TRI.components(V, 6).pieces);
    }
  });
  // the union of thousands of grown boxes left collapsed slivers here, so some edges had four faces
  it.each([4, 6, 11, 15])("a whole version %i sculpture with struts is one closed solid", async (version) => {
    const qr = ["a", "b", "c"].map((x) => qrMatrix("https://example.com/" + x, version, "H"));
    const r = TRI.generate({ qr, version, level: "H", mode: "3qr", method: "strut" });
    const [body] = sculptureParts(r, 0.2, 3, new Set(), { model: "#000000", finder: "#000000" });
    const m = await buildMesh(body.boxes, body.scale);
    expect(m.closed).toBe(true);
    expect(m.pieces).toBe(1);
  }, 60_000);
});
