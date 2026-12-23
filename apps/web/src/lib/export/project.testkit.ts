// Test helpers: what a finished mesh looks like from the three scanning directions, and what a real decoder reads there.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import type { Mesh } from "./mesh";

export function loadDecoder() {
  const wasm = readFileSync(createRequire(import.meta.url).resolve("zxing-wasm/reader/zxing_reader.wasm"));
  prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer } });
}

export interface Picture {
  w: number;
  h: number;
  /** 1 where material blocks the light */
  dark: Uint8Array;
  /** pixel of the sculpture's own corner, top left on screen */
  at: [number, number];
}

/**
 * The backlit silhouette in view 0 top (from +z), 1 front (from -y) or 2 side (from +x), as the viewer there sees it, `px` pixels per module, with a light
 * margin. Every triangle is filled, so the picture comes from the mesh and not from the boxes it was made of.
 */
export function silhouetteOf({ verts, tris }: Pick<Mesh, "verts" | "tris">, view: number, side: number, module: number, px: number): Picture {
  // screen x and y (down) of a point, from the sculpture's corner
  const screen = (i: number) => {
    const [x, y, z] = [verts[3 * i], verts[3 * i + 1], verts[3 * i + 2]];
    return (view === 0 ? [x, side - y] : view === 1 ? [x, side - z] : [y, side - z]).map((v) => (v / module) * px);
  };
  const P = Array.from({ length: verts.length / 3 }, (_, i) => screen(i)), pad = 4 * px;
  const lo = [0, 1].map((k) => Math.floor(P.reduce((m, p) => Math.min(m, p[k]), 0)) - pad), hi = [0, 1].map((k) => Math.ceil(P.reduce((m, p) => Math.max(m, p[k]), 0)) + pad);
  const w = hi[0] - lo[0], h = hi[1] - lo[1], dark = new Uint8Array(w * h);
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [P[tris[t]], P[tris[t + 1]], P[tris[t + 2]]];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-6) continue;
    for (let y = Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5); y + 0.5 <= Math.max(a[1], b[1], c[1]); y++)
      for (let x = Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5); x + 0.5 <= Math.max(a[0], b[0], c[0]); x++) {
        const inside = [[a, b], [b, c], [c, a]].every(([p, q]) => ((q[0] - p[0]) * (y + 0.5 - p[1]) - (q[1] - p[1]) * (x + 0.5 - p[0])) * Math.sign(area) >= -1e-9);
        if (inside) dark[(y - lo[1]) * w + x - lo[0]] = 1;
      }
  }
  return { w, h, dark, at: [-lo[0], -lo[1]] };
}

/** the mean over a window of 2r + 1 pixels each way, light outside: thin struts fade as they do through a lens */
function soften({ w, h, dark }: Picture, r: number): Float32Array {
  let a = Float32Array.from(dark, (v) => (v ? 0 : 255));
  if (!r) return a;
  for (const [len, lines, step, next] of [[w, h, 1, w], [h, w, w, 1], [w, h, 1, w], [h, w, w, 1]]) {
    const b = new Float32Array(w * h).fill(255);
    for (let l = 0; l < lines; l++) {
      const v = (i: number) => (i < 0 || i >= len ? 255 : a[l * next + i * step]);
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += v(i);
      for (let i = 0; i < len; i++, sum += v(i + r) - v(i - r - 1)) b[l * next + i * step] = sum / (2 * r + 1);
    }
    a = b;
  }
  return a;
}

/** the text a decoder reads, softening the picture a little more each time as the app's own scanner does */
export async function read(p: Picture, blurs = [0, 1, 2, 3]): Promise<string | undefined> {
  for (const r of blurs) {
    const data = new Uint8ClampedArray(p.w * p.h * 4).fill(255);
    soften(p, r).forEach((v, i) => data.fill(v, 4 * i, 4 * i + 3));
    const found = await readBarcodes({ data, width: p.w, height: p.h, colorSpace: "srgb" } as ImageData, { formats: ["QRCode"], tryHarder: true, tryInvert: false });
    const hit = found.find((x) => x.isValid);
    if (hit) return hit.text;
  }
}
