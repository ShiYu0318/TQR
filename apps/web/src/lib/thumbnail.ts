// The picture of a sculpture in the list of saved designs, drawn straight from its voxels: solid shading in the model's
// colour, whatever look is on screen.
import type { Result } from "@tqr/tri-core";
import { luminance } from "./colour";

/** how light the three visible faces are: +x, +y and +z */
const SHADE = [0.55, 0.78, 1];

/**
 * RGBA pixels of the sculpture from the isometric view of the 3D stage, by walking one ray per pixel through the grid.
 * Struts are too thin to show at this size.
 */
export function isoPixels({ V, n }: Pick<Result, "V" | "n">, w: number, h: number, hex: string): Uint8ClampedArray {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const back = luminance(hex) < 0.12 ? [198, 204, 210] : [28, 33, 40]; // a dark model needs a light backdrop
  const out = new Uint8ClampedArray(w * h * 4);
  // unit vectors in cell coordinates: towards the scene, screen right and screen up
  const a = 1 / Math.sqrt(3), d = DIR.map((s) => s * a), right = RIGHT.map((s) => s / Math.SQRT2), up = UP.map((s) => s / Math.sqrt(6));
  const scale = (n * 1.75) / Math.min(w, h); // cells per pixel: the cube's diagonal outline just fits
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5 - w / 2) * scale, v = (h / 2 - py - 0.5) * scale;
      const face = hit(V, n, d, [0, 1, 2].map((k) => n / 2 + right[k] * u + up[k] * v - d[k] * n * 2));
      const c = face < 0 ? back : rgb.map((x) => x * SHADE[face]), i = (py * w + px) * 4;
      (out[i] = c[0]), (out[i + 1] = c[1]), (out[i + 2] = c[2]), (out[i + 3] = 255);
    }
  return out;
}

// the camera at azimuth 45, elevation 35.26 looks along these signs of (x, y, z)
const DIR = [-1, -1, -1];
const RIGHT = [-1, 1, 0];
const UP = [-1, -1, 2];

/** the axis of the first face a ray from p along d meets, or -1 */
function hit(V: Uint8Array, n: number, d: number[], p: number[]): number {
  // enter the grid's bounding box
  let near = 0, far = Infinity, axis = -1;
  for (let k = 0; k < 3; k++) {
    const t0 = ((d[k] > 0 ? 0 : n) - p[k]) / d[k], t1 = ((d[k] > 0 ? n : 0) - p[k]) / d[k];
    if (t0 > near) (near = t0), (axis = k);
    far = Math.min(far, t1);
  }
  if (near >= far) return -1;
  const cell = p.map((x, k) => (k === axis ? (d[k] > 0 ? 0 : n - 1) : Math.max(0, Math.min(n - 1, Math.floor(x + d[k] * near)))));
  const next = cell.map((c, k) => (c + (d[k] > 0 ? 1 : 0) - p[k]) / d[k]);
  for (;;) {
    if (V[(cell[0] * n + cell[1]) * n + cell[2]]) return axis;
    axis = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
    cell[axis] += Math.sign(d[axis]);
    if (cell[axis] < 0 || cell[axis] >= n) return -1;
    next[axis] += Math.abs(1 / d[axis]);
  }
}

/** the same as a small image (data URL), or null where there is no canvas (tests) */
export function sculptureThumb(result: Result, hex: string): string | null {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = 240;
  cv.height = 180;
  cv.getContext("2d")!.putImageData(new ImageData(isoPixels(result, 240, 180, hex) as Uint8ClampedArray<ArrayBuffer>, 240, 180), 0, 0);
  return cv.toDataURL("image/webp", 0.8);
}
