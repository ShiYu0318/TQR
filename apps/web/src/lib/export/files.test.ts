// The files as a slicer reads them: parse each one back and check units, size, volume and that it is a closed solid.
import { describe, expect, it } from "vitest";
import { TILE } from "@/lib/tile";
import TRI from "@tqr/tri-core";
import { qrMatrix } from "@/lib/qr";
import { buildFile } from "./job";
import { isClosed, sculptureParts, tileParts, type Part } from "./mesh";

interface Read {
  verts: number[];
  tris: number[];
}

/** the stored files of a ZIP, by name */
async function unzip(blob: Blob) {
  const b = new Uint8Array(await blob.arrayBuffer()), dv = new DataView(b.buffer), out: Record<string, string> = {}, text = new TextDecoder();
  let at = dv.getUint32(b.length - 6, true);
  for (let i = dv.getUint16(b.length - 12, true); i > 0; i--) {
    const size = dv.getUint32(at + 20, true), name = dv.getUint16(at + 28, true), local = dv.getUint32(at + 42, true);
    const data = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    out[text.decode(b.slice(at + 46, at + 46 + name))] = text.decode(b.slice(data, data + size));
    at += 46 + name;
  }
  return out;
}

/** triangles of a binary STL, vertices merged by position as slicers do; normals must match the winding */
async function readStl(blob: Blob): Promise<Read> {
  const dv = new DataView(await blob.arrayBuffer()), n = dv.getUint32(80, true), ids = new Map<string, number>(), verts: number[] = [], tris: number[] = [];
  expect(dv.byteLength).toBe(84 + 50 * n);
  for (let i = 0, wrong = 0; i < n; i++) {
    const f = Array.from({ length: 12 }, (_, k) => dv.getFloat32(84 + 50 * i + 4 * k, true)), u = [0, 1, 2].map((k) => f[6 + k] - f[3 + k]), w = [0, 1, 2].map((k) => f[9 + k] - f[3 + k]);
    const cross = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (Math.abs((cross[0] * f[0] + cross[1] * f[1] + cross[2] * f[2]) / Math.hypot(...cross) - 1) > 1e-3) wrong++;
    for (let k = 3; k < 12; k += 3) {
      const key = f.slice(k, k + 3).join();
      if (!ids.has(key)) {
        ids.set(key, ids.size);
        verts.push(...f.slice(k, k + 3));
      }
      tris.push(ids.get(key)!);
    }
    if (i === n - 1) expect(wrong).toBe(0);
  }
  return { verts, tris };
}

async function readObj(blob: Blob) {
  const text = await blob.text(), rows = (tag: string) => text.split("\n").filter((l) => l.startsWith(tag + " ")).flatMap((l) => l.split(" ").slice(1).map(Number));
  return { header: text.split("\n")[0], verts: rows("v"), tris: rows("f").map((i) => i - 1) };
}

async function read3mf(blob: Blob) {
  const xml = (await unzip(blob))["3D/3dmodel.model"], num = (s: string, re: RegExp) => Array.from(s.matchAll(re), (m) => m.slice(1).map(Number)).flat();
  const objects = Array.from(xml.matchAll(/<object id="\d+" name="([^"]*)"[^>]*><mesh>(.*?)<\/mesh>/g), ([, name, body]) => ({
    name,
    verts: num(body, /<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"\/>/g),
    tris: num(body, /<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"\/>/g),
  }));
  return { unit: /<model unit="(\w+)"/.exec(xml)![1], objects };
}

/** enclosed volume, overall size and the smallest triangle area */
function measure({ verts, tris }: Read) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  verts.forEach((x, i) => {
    lo[i % 3] = Math.min(lo[i % 3], x);
    hi[i % 3] = Math.max(hi[i % 3], x);
  });
  let volume = 0, smallest = Infinity;
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => verts.slice(3 * tris[i + k], 3 * tris[i + k] + 3));
    const u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]);
    const cross = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    smallest = Math.min(smallest, Math.hypot(...cross) / 2);
    volume += (a[0] * cross[0] + a[1] * cross[1] + a[2] * cross[2]) / 6;
  }
  return { volume, size: hi.map((x, k) => x - lo[k]), smallest };
}

/** volume (mm³) and size (mm) of disjoint boxes */
function expected({ boxes, scale }: Part) {
  let volume = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < boxes.length; i += 6) {
    volume += (boxes[i + 3] - boxes[i]) * (boxes[i + 4] - boxes[i + 1]) * (boxes[i + 5] - boxes[i + 2]) * scale ** 3;
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], boxes[i + k] * scale);
      hi[k] = Math.max(hi[k], boxes[i + 3 + k] * scale);
    }
  }
  return { volume, size: hi.map((x, k) => x - lo[k]) };
}

function expectSolid(read: Read, want: { volume: number; size: number[] }) {
  expect(isClosed(read.verts, read.tris)).toBe(true);
  const got = measure(read);
  expect(got.smallest).toBeGreaterThan(1e-6);
  expect(Math.abs(got.volume / want.volume - 1)).toBeLessThan(0.02);
  got.size.forEach((x, k) => expect(Math.abs(x - want.size[k])).toBeLessThan(0.01));
}

const qr = ["a", "b", "c"].map((x) => qrMatrix("https://example.com/" + x, 3, "H"));
const sculpture = TRI.generate({ qr, version: 3, level: "H", mode: "3qr", method: "strut" });
const finder = new Set(Array.from(sculpture.V.keys()).filter((c) => sculpture.V[c] && c % sculpture.n < 7));
const parts = sculptureParts(sculpture, 0.2, 3, finder, { model: "#223344", finder: "#aa0000" });
/** the cubes cover each view's outline: 29 modules of 3 mm */
const SIZE = [87, 87, 87];
/** cubes, plus struts where they run outside the cubes */
const volume = (() => {
  const k = 5, M = sculpture.n * k, grid = new Uint8Array(M ** 3);
  for (const { boxes } of parts)
    for (let i = 0; i < boxes.length; i += 6)
      for (let x = boxes[i]; x < boxes[i + 3]; x++) for (let y = boxes[i + 1]; y < boxes[i + 4]; y++) grid.fill(1, (x * M + y) * M + boxes[i + 2], (x * M + y) * M + boxes[i + 5]);
  return grid.reduce((s, v) => s + v, 0) * 0.6 ** 3;
})();

describe("STL and OBJ", () => {
  it("STL reads back as one closed solid in mm", async () => {
    const file = await buildFile("stl", parts), read = await readStl(file.blob);
    expect(file).toMatchObject({ closed: true, pieces: [1], triangles: read.tris.length / 3 });
    expectSolid(read, { volume, size: SIZE });
  });
  it("OBJ reads back as one closed solid in mm", async () => {
    const file = await buildFile("obj", parts), read = await readObj(file.blob);
    expect(file).toMatchObject({ closed: true, pieces: [1], triangles: read.tris.length / 3 });
    expect(read.header).toContain("(mm)");
    expectSolid(read, { volume, size: SIZE });
  });
});

describe("3MF", () => {
  it("the tile's two parts are closed solids without flat triangles", async () => {
    const parts = tileParts(TILE, 5, { dark: "#111111", light: "#eeeeee" });
    const { unit, objects } = await read3mf((await buildFile("3mf", parts)).blob);
    expect(unit).toBe("millimeter");
    expect(objects.map((o) => o.name)).toEqual(["light", "dark"]);
    objects.forEach((o, i) => expectSolid(o, expected(parts[i])));
  });
  it("the sculpture's body and finder parts are closed and fill the whole together", async () => {
    const { unit, objects } = await read3mf((await buildFile("3mf", parts)).blob);
    expect(unit).toBe("millimeter");
    expect(objects.map((o) => o.name)).toEqual(["body", "finder"]);
    for (const o of objects) expect(isClosed(o.verts, o.tris)).toBe(true);
    // struts may run into finder cubes, so the parts can overlap a little
    const sum = objects.reduce((s, o) => s + measure(o).volume, 0);
    expect(sum / volume).toBeGreaterThan(0.98);
    expect(sum / volume).toBeLessThan(1.05);
  });
});
