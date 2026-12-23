import { beforeEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import TRI from "@tqr/tri-core";
import { cellCentre } from "@/three/geometry";
import { silhouetteImage } from "./export/twoD";
import { useStudio } from "@/store";
import { ISO_AZIMUTH, ISO_ELEVATION, SIL_AZIMUTH, dirOf } from "@/three/live";
import { placeholder, prepare } from "./solve";
import { showResult } from "./actions";

const shown = (look: "sil" | "real" | "solid" | "pieces", iso: boolean) => {
  useStudio.getState().setLook({ look });
  showResult(placeholder(), [], undefined, iso);
  const { azimuth, elevation } = useStudio.getState().viewRequest;
  return [azimuth, elevation];
};

describe("the view after generating", () => {
  beforeEach(() => useStudio.setState(useStudio.getInitialState()));
  it("is the front in the silhouette look, where the isometric view is a black shape", () => {
    expect(shown("sil", true)).toEqual([SIL_AZIMUTH.front, 0]);
  });
  it("is isometric in the other looks", () => {
    for (const look of ["real", "solid", "pieces"] as const) expect(shown(look, true)).toEqual([ISO_AZIMUTH, ISO_ELEVATION]);
    expect(shown("real", false)).toEqual([SIL_AZIMUTH.front, 0]);
  });
});

describe("the sculpture's reading sides", () => {
  it("show each code turned at most, never mirrored, as the camera sees it", () => {
    const { spec } = prepare(useStudio.getInitialState().design), r = TRI.generate(spec), n = r.n;
    const views = [[SIL_AZIMUTH.top, 90], [SIL_AZIMUTH.front, 0], [SIL_AZIMUTH.side, 0]];
    views.forEach(([azimuth, elevation], i) => {
      const camera = new THREE.OrthographicCamera(-n / 2, n / 2, n / 2, -n / 2, 0.1, 1000);
      camera.position.copy(dirOf(azimuth, Math.min(89.9, elevation))).multiplyScalar(200);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      const seen = new Uint8Array(n * n);
      r.V.forEach((on, c) => {
        if (!on) return;
        const p = new THREE.Vector3(...cellCentre(c, n, 1)).applyMatrix4(camera.matrixWorldInverse);
        seen[Math.round(n / 2 - 0.5 - p.y) * n + Math.round(p.x + n / 2 - 0.5)] = 1;
      });
      expect(Array.from(silhouetteImage(r, i).S), `picture of view ${i}`).toEqual(Array.from(seen));
      // rows of the matrix run right and columns up: a quarter turn, while a mirror image would be a transpose
      const same = seen.reduce((k, v, p) => k + +(v === spec.qr[i][(p % n) * n + n - 1 - Math.floor(p / n)]), 0) / (n * n);
      expect(same, `view ${i}`).toBeGreaterThan(0.9);
    });
  });
});
