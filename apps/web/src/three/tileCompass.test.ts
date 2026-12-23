// The tile's compass: where north and east end up in the picture when the top view is chosen.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { TILE } from "@/lib/tile";
import { tilePoint } from "./geometry";
import { TILE_TOP_AZIMUTH, dirOf } from "./live";

/** a tile point in the picture (x right, y up) of a camera at this azimuth / elevation */
function picture(point: [number, number, number], azimuth: number, elevation: number) {
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 5000);
  camera.position.copy(dirOf(azimuth, elevation)).multiplyScalar(1000);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return new THREE.Vector3(...point).project(camera);
}

describe("tile compass", () => {
  const [w, d, h] = TILE.dims, north = tilePoint(TILE, w / 2, d, h), east = tilePoint(TILE, w, d / 2, h);
  it("shows north up and east right in the top view, like the direction pad", () => {
    expect(picture(north, TILE_TOP_AZIMUTH, 89.9).y).toBeGreaterThan(0.1);
    expect(picture(east, TILE_TOP_AZIMUTH, 89.9).x).toBeGreaterThan(0.1);
  });
  it("puts each side's camera on that side", () => {
    expect(dirOf(0, 40).dot(new THREE.Vector3(...north))).toBeGreaterThan(0);
    expect(dirOf(90, 40).dot(new THREE.Vector3(...east))).toBeGreaterThan(0);
  });
  it("shows the top code upright: its corner without a finder is at the lower right", () => {
    // black top faces inside each corner's 7 x 7 modules; a finder has a solid 3 x 3 centre
    const cell = 5 / TILE.vox, quiet = 4 * cell, n = w / cell - 8;
    const dark = (i: number, j: number) => {
      const x = quiet + (i + 0.5) * cell, y = quiet + (j + 0.5) * cell;
      for (let k = 0; k < TILE.black.length; k += 6) {
        const [x0, y0, , x1, y1] = Array.from(TILE.black).slice(k, k + 5);
        if (x > x0 && x < x1 && y > y0 && y < y1) return true;
      }
      return false;
    };
    const finder = (i0: number, j0: number) => [2, 3, 4].every((a) => [2, 3, 4].every((b) => dark(i0 + a, j0 + b))) && [1, 5].every((a) => !dark(i0 + a, j0 + 3));
    expect([finder(0, n - 7), finder(n - 7, n - 7), finder(0, 0), finder(n - 7, 0)]).toEqual([true, true, true, false]);
  });
});
