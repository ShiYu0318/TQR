import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useStudio } from "@/store";
import { placeStudio } from "./Backdrop";
import { viewDirection } from "./CameraRig";
import { farDistanceCm } from "./geometry";
import { tileDistanceCm } from "@/lib/tile";
import { asScanned, readTarget } from "./silhouette";

/** one picture of the model from any side, at any size, whatever the stage shows */
export interface Shot {
  azimuth: number;
  elevation: number;
  /** 1 fills the free part of the frame with the code, 0 leaves room for the model to turn */
  near: number;
  width: number;
  height: number;
  /** px at the top and bottom that the model stays clear of */
  top: number;
  bottom: number;
  /** as a black silhouette on white, which is what reads as a code */
  silhouette: boolean;
}

/** set by <Film/> while the canvas lives */
export let takeShot: ((shot: Shot) => Promise<ImageData>) | null = null;

/** Draws frames of an animation off screen with the stage's own scene. `size`: framing size of the model in mm. */
export function Film({ size }: { size: number }) {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;

  useEffect(() => {
    let target: THREE.WebGLRenderTarget | null = null, buffer = new Uint8Array(0);
    takeShot = async (s) => {
      const { model, result, moduleMm } = useStudio.getState(), tile = model === "tile";
      if (target?.width !== s.width || target.height !== s.height) {
        target?.dispose();
        target = new THREE.WebGLRenderTarget(s.width, s.height, { colorSpace: THREE.SRGBColorSpace, samples: 4 });
        buffer = new Uint8Array(s.width * s.height * 4);
      }
      const free = s.height - s.top - s.bottom, box = Math.min(s.width, free);
      const across = (size * (tile ? 1.5 : 1.38)) / (1 + (tile ? 0.25 : 0.45) * s.near); // mm that fill the box
      const d = 10 * (tile ? tileDistanceCm(size) : result ? farDistanceCm(result.n, moduleMm.sil) : 600);

      // borrowed: the lights ride on the stage's camera. All of this runs before the browser draws the stage again.
      const own = new THREE.PerspectiveCamera().copy(camera, false), restore = asScanned(scene, s.silhouette);
      camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan((across * s.height) / box / 2 / d));
      camera.aspect = s.width / s.height;
      camera.near = Math.max(1, d - size * 2);
      camera.far = d + size * 2;
      camera.setViewOffset(s.width, s.height, 0, (s.bottom - s.top) / 2, s.width, s.height);
      camera.up.set(0, 1, 0);
      camera.position.copy(viewDirection(s.azimuth, s.elevation)).multiplyScalar(d);
      camera.lookAt(0, 0, 0);
      placeStudio?.(camera);
      gl.setRenderTarget(target);
      gl.render(scene, camera);
      gl.setRenderTarget(null);
      restore();
      camera.copy(own, false);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      placeStudio?.(camera);
      return readTarget(gl, target, buffer);
    };
    return () => {
      takeShot = null;
      target?.dispose();
    };
  }, [gl, scene, camera, size]);
  return null;
}
