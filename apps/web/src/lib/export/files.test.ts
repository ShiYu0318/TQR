// The files as a slicer reads them: parse each one back and check units, size, volume and that it is a closed solid.
import { describe, expect, it } from "vitest";
import { TILE } from "@/lib/tile";
import { threeMF } from "./formats";
import { buildMesh, isClosed, tileParts, type Part } from "./mesh";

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

describe("3MF", () => {
  it("the tile's two parts are closed solids without flat triangles", async () => {
    const parts = tileParts(TILE, 5, { dark: "#111111", light: "#eeeeee" });
    const meshes = await Promise.all(parts.map(async (p) => ({ ...p, mesh: await buildMesh(p.boxes, p.scale) })));
    const { unit, objects } = await read3mf(threeMF(meshes));
    expect(unit).toBe("millimeter");
    expect(objects.map((o) => o.name)).toEqual(["light", "dark"]);
    objects.forEach((o, i) => expectSolid(o, expected(parts[i])));
  });
});
