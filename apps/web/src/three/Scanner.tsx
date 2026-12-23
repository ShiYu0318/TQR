import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { FIELD, WHITE, asScanned, readTarget } from "./silhouette";

/** renders the frame a scanner would see and returns its pixels; set by <Scanner/> while the canvas lives */
export let captureScan: (() => Promise<ImageData>) | null = null;
/** the view on screen as a PNG, a silhouette on plain white; set by <Scanner/> while the canvas lives */
export let captureView: (() => Promise<Blob>) | null = null;

const MIN_WIDTH = 900; // rendered frames below ~900 px wide decode poorly
const MAX_WIDTH = 1200; // the decoder shrinks the frame first anyway; more pixels only cost read-back and decode time
const PER_MODULE = 20; // but a large code needs this many pixels of the frame's short side per module (about 11 on the code itself)

/**
 * What a scanner sees of the sculpture is its backlit silhouette, whatever look is on screen: for another look, draw
 * that silhouette (black cubes, white field, no floor) into an off-screen target at least 900 px wide (more for a large code, `modules` across), read it, and
 * put the look back. The on-screen canvas is never touched, so nothing flickers. The frame is read back
 * asynchronously, so the page never waits for the GPU to finish it.
 */
export function Scanner({ backlitForScan, modules }: { backlitForScan: boolean; modules: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);

  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const wanted = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, size.width * gl.getPixelRatio()));
    const w = Math.round(Math.max(wanted, modules * PER_MODULE * Math.max(1, aspect))), h = Math.round(w / aspect);
    const target = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace, samples: 4 });
    const buffer = new Uint8Array(w * h * 4);
    captureScan = async () => {
      const restore = asScanned(scene, backlitForScan);
      gl.setRenderTarget(target);
      gl.render(scene, camera);
      gl.setRenderTarget(null);
      restore();
      return readTarget(gl, target, buffer); // handed over to the scan worker
    };
    captureView = () => {
      const shown = scene.background;
      if (shown === FIELD) scene.background = WHITE;
      gl.render(scene, camera);
      const png = new Promise<Blob>((res, rej) => gl.domElement.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), "image/png"));
      scene.background = shown;
      if (shown === FIELD) gl.render(scene, camera); // toBlob has its copy; the stage never shows the white one
      return png;
    };
    return () => {
      captureScan = null;
      captureView = null;
      target.dispose();
    };
  }, [gl, scene, camera, size, backlitForScan, modules]);
  return null;
}
