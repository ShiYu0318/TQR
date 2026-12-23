// The tile generator must build the same voxels as src/tqr/egg2.py (fixture from tests/make_tile_ref.py).
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import QQR from "../tile.js";
import ref from "../../../tests/fixtures/js_ref_tile.json";
import demo from "../../../apps/web/src/data/tile.json";

const unpack = (s) => new Uint8Array(inflateSync(Buffer.from(s, "base64")));
/** number of differing entries, or -1 when the lengths differ */
const diff = (a, b) => (a.length === b.length ? a.reduce((s, x, i) => s + (x !== b[i] ? 1 : 0), 0) : -1);
const build = (R, more) =>
  QQR.generate({ qr: R.qr.map(unpack), links: R.links, pitch: R.p, height: R.h, border: R.border, ...more });

describe("same tile as Python", () => {
  for (const [name, R] of Object.entries(ref)) {
    it(`${name}: versions ${R.natural} at version ${R.version}`, () => {
      const r = build(R), [X, Y, Z] = R.shape, G = QQR.voxels(r, false);
      const floor = unpack(R.floor), wall = unpack(R.wall), cap = unpack(R.cap);
      expect(r.version).toBe(R.version);
      expect(QQR.VIEWS.map((v) => r.views[v].rotation)).toEqual(R.rots);
      expect(G.length).toBe(X * Y * Z);
      let bad = 0;
      for (let a = 0; a < X * Y; a++)
        for (let z = 0; z < Z; z++) if (G[a * Z + z] !== (z === 0 ? floor : z === Z - 1 ? cap : wall)[a]) bad++;
      expect(bad).toBe(0);
    });
  }
  it("the demo tile the app ships, box for box", () => {
    expect(QQR.toTileData(build(ref.demo))).toEqual(demo);
  });
});

describe("tile data", () => {
  it("boxes cover every voxel of their colour once, also with a thicker skin and no base", () => {
    for (const more of [{}, { skin: 2, base: 0 }]) {
      const r = build(ref.mixed, more), G = QQR.voxels(r), [X, Y, Z] = r.dims, B = new Uint8Array(X * Y * Z);
      [r.white, r.black].forEach((flat, k) => {
        for (let i = 0; i < flat.length; i += 6)
          for (let x = flat[i]; x < flat[i + 3]; x++)
            for (let y = flat[i + 1]; y < flat[i + 4]; y++)
              for (let z = flat[i + 2]; z < flat[i + 5]; z++) B[(x * Y + y) * Z + z] += k + 1 + (B[(x * Y + y) * Z + z] ? 10 : 0);
      });
      expect(diff(B, G)).toBe(0);
    }
  });
  it("maps cells to the modules each viewer sees, with no view mirrored", () => {
    const R = ref.mixed, r = build(R), n = r.n;
    QQR.VIEWS.forEach((v, q) => {
      const M = unpack(R.qr[q]), info = r.views[v], at = (row, col) => info.cellModule[QQR.cellOf(v, row, col, n)];
      expect(new Set(info.cellModule).size).toBe(n * n);
      expect(diff(info.cellDark, Uint8Array.from(info.cellModule, (m) => M[m]))).toBe(0);
      // one step right and one step down in the viewer's image keep their handedness in the matrix
      const xy = (m) => [m % n, Math.floor(m / n)], o = xy(at(9, 9)), a = xy(at(9, 10)), b = xy(at(10, 9));
      expect((a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])).toBe(1);
    });
    // each viewer's image right, in world cells: north and south face each other, so do east and west
    const right = (v) => { const a = QQR.cellOf(v, 5, 5, n), b = QQR.cellOf(v, 5, 6, n); return [Math.floor(b / n) - Math.floor(a / n), (b % n) - (a % n)]; };
    expect(QQR.VIEWS.map(right)).toEqual([[1, 0], [-1, 0], [0, 1], [1, 0], [0, -1]]);
  });
  it("lines up all alignment patterns from version 7 on", () => {
    const n = 45, F = QQR.functionMask(n), at = (r, c) => F[r * n + c];
    expect([at(22, 22), at(38, 38), at(22, 38), at(38, 22), at(4, 22), at(22, 4)]).toEqual([1, 1, 1, 1, 1, 1]);
    expect([at(30, 30), at(12, 12)]).toEqual([0, 0]);
  });
  it("reports size and print layers", () => {
    const { stats } = build(ref.demo);
    expect(stats.sizeMm).toEqual([185, 185, 6.25]);
    expect(stats.layers).toBe(32);
  });
});

describe("texts and errors", () => {
  // stands in for a QR encoder: one version per ten characters
  const encode = (text, level, version) => new Uint8Array((17 + 4 * (version || Math.ceil(text.length / 10))) ** 2);
  const texts = ["a", "b", "c".repeat(25), "d", "e"];
  it("brings every text to one version", () => {
    expect(QQR.generate({ texts, encode }).version).toBe(3);
    expect(QQR.generate({ texts, encode, version: 4 }).version).toBe(4);
    expect(QQR.generate({ texts, encode }).views.E.link).toBe(texts[2]);
  });
  it("names what is wrong", () => {
    const m = (v) => new Uint8Array((17 + 4 * v) ** 2);
    expect(() => QQR.generate({ texts, encode, version: 2 })).toThrow("TILE_VERSION_TOO_SMALL:3");
    expect(() => QQR.generate({ qr: [m(2), m(2), m(2)] })).toThrow("TILE_NEEDS_FIVE");
    expect(() => QQR.generate({ qr: [m(2), m(2), m(3), m(2), m(2)] })).toThrow("TILE_VERSIONS_DIFFER");
    expect(() => QQR.generate({ qr: Array(5).fill(m(2)), pitch: 4, skin: 2 })).toThrow("TILE_BAD_PARAM:skin");
  });
});
