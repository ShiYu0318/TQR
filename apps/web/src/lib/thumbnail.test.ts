import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cellCentre } from "@/three/geometry";
import { ISO_AZIMUTH, ISO_ELEVATION, dirOf } from "@/three/live";
import { isoPixels } from "./thumbnail";

const n = 9, W = 180;
const at = (x: number, y: number, z: number) => (x * n + y) * n + z;
/** mean position of the pixels that are not the backdrop (the corner's colour) */
function centroid(px: Uint8ClampedArray) {
  let x = 0, y = 0, k = 0;
  for (let i = 0; i < W * W; i++) if (px[i * 4] !== px[0]) (x += i % W), (y += Math.floor(i / W)), k++;
  return { x: x / k + 0.5, y: y / k + 0.5, k };
}

describe("sculpture thumbnail", () => {
  it("puts every cell where the stage's isometric camera sees it (not mirrored)", () => {
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
    camera.position.copy(dirOf(ISO_AZIMUTH, ISO_ELEVATION)).multiplyScalar(100);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    for (const [x, y, z] of [[8, 0, 0], [0, 8, 0], [0, 0, 8], [8, 8, 1], [2, 5, 7]]) {
      const V = new Uint8Array(n ** 3);
      V[at(x, y, z)] = 1;
      const seen = new THREE.Vector3(...cellCentre(at(x, y, z), n, 1)).applyMatrix4(camera.matrixWorldInverse), k = W / (n * 1.75);
      const c = centroid(isoPixels({ V, n }, W, W, "#d9dee3"));
      expect(c.k).toBeGreaterThan(50);
      expect(Math.abs(c.x - (W / 2 + seen.x * k))).toBeLessThan(1);
      expect(Math.abs(c.y - (W / 2 - seen.y * k))).toBeLessThan(1);
    }
  });
  it("shows a dark model as three shades on a light backdrop, inside the frame", () => {
    const px = isoPixels({ V: new Uint8Array(n ** 3).fill(1), n }, W, W, "#2b2f33"), tones = new Set<number>();
    for (let i = 0; i < W * W; i++) tones.add(px[i * 4]);
    expect(tones.size).toBe(4);
    expect(px[0]).toBeGreaterThan(150);
    for (let i = 0; i < W; i++) expect(px[i * 4]).toBe(px[0]);
  });
});
