import * as THREE from "three";
import { SILHOUETTE } from "./Sculpture";

export const WHITE = new THREE.Color(0xffffff);
/** behind the silhouette on the stage: easier on the eyes than white in a dark page, and still light enough to scan */
export const FIELD = new THREE.Color("#c3cdd9");

/**
 * Turn the scene into what a scanner sees until the returned function is called: clear parts gone (what they do to the
 * light is not simulated) and, with `backlit`, black cubes in front of a white field without a floor.
 */
export function asScanned(scene: THREE.Scene, backlit: boolean): () => void {
  const swaps: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [], hidden: THREE.Object3D[] = [];
  const background = scene.background;
  const hide = (o: THREE.Object3D) => o.visible && (hidden.push(o), (o.visible = false));
  scene.traverse((o) => {
    if (o.name === "ghost") hide(o);
    if (!backlit) return;
    if (o.name === "studio") hide(o);
    if (o.name === "cubes" || o.name === "struts" || o.name === "stand") swaps.push([o as THREE.Mesh, (o as THREE.Mesh).material]), ((o as THREE.Mesh).material = SILHOUETTE);
  });
  if (backlit) scene.background = WHITE;
  return () => {
    swaps.forEach(([m, mat]) => (m.material = mat));
    hidden.forEach((o) => (o.visible = true));
    scene.background = background;
  };
}

/**
 * The pixels of a render target, top row first (GL rows run bottom-up), read without making the page wait for the GPU.
 * That wait runs on timers, which browsers slow to one a second in a hidden tab, so there the page does wait.
 */
export async function readTarget(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, buffer: Uint8Array): Promise<ImageData> {
  const w = target.width, h = target.height, out = new Uint8ClampedArray(w * h * 4);
  if (document.hidden) gl.readRenderTargetPixels(target, 0, 0, w, h, buffer);
  else await gl.readRenderTargetPixelsAsync(target, 0, 0, w, h, buffer);
  for (let y = 0; y < h; y++) out.set(buffer.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  return new ImageData(out, w, h);
}
