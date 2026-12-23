import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { useCompact } from "@/lib/compact";
import { slantZoom, type Box } from "@/lib/slantZoom";
import { useStudio } from "@/store";

interface Props {
  /** framing size of the model in scene units (mm) */
  size: number;
  minPolar: number;
  maxPolar: number;
  /** what has to stay clear of the control bar in slanted views, besides the model itself */
  keep: readonly Box[];
}

/** height of the control bar over the bottom of the stage, in px: the model is centred in the space above it */
const BAR_PX = 116;

const D2R = THREE.MathUtils.degToRad;

const EDGE = 0.97; // a little air around what has to stay clear

/** unit vector from the target to a camera at this azimuth / elevation (azimuth 0 looks along +z) */
export function viewDirection(azimuth: number, elevation: number, out = new THREE.Vector3()) {
  const a = D2R(azimuth), e = D2R(Math.max(-89.9, Math.min(89.9, elevation)));
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

/**
 * Distance is a dolly zoom: the field of view narrows as the camera backs off, so the model keeps its size on screen
 * and only the perspective weakens (from several metres it is close to orthographic, like a telephoto shot).
 */
export function CameraRig({ size, minPolar, maxPolar, keep }: Props) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const invalidate = useThree((s) => s.invalidate);
  const narrow = useThree((s) => Math.min(1, s.size.width / Math.max(1, s.size.height))); // an upright screen: fit the width
  const width = useThree((s) => s.size.width), height = useThree((s) => s.size.height);
  const compact = useCompact(), clean = useStudio((s) => s.clean || s.display);
  const bar = compact || clean ? 0 : BAR_PX;
  const controls = useRef<OrbitControlsImpl>(null);
  const distanceCm = useStudio((s) => s.camera.distanceCm);
  const request = useStudio((s) => s.viewRequest);
  const setCamera = useStudio((s) => s.setCamera);
  const spinning = useStudio((s) => s.camera.spin !== null);
  const applied = useRef(-1);
  const zoom = useRef(1);
  const axes = useRef([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);

  useFrame(() => {
    const [right, up, toward] = axes.current, half = (size * 0.72) / narrow;
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(right, up, toward);
    const z = slantZoom(keep, up.toArray(), toward.toArray(), half * (1 - bar / height) * EDGE);
    if (Math.abs(z - zoom.current) < 1e-4) return;
    zoom.current = z;
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan((half * z) / camera.position.length()));
    camera.updateProjectionMatrix();
  });

  useEffect(() => {
    const d = distanceCm * 10;
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan((size * 0.72 * zoom.current) / narrow / d));
    camera.near = Math.max(1, d - size * 2);
    camera.far = d + size * 2;
    camera.updateProjectionMatrix();
    camera.position.setLength(d);
    controls.current?.update();
    invalidate();
  }, [camera, distanceCm, size, narrow, invalidate]);

  useEffect(() => {
    if (bar) camera.setViewOffset(width, height, 0, bar / 2, width, height);
    else camera.clearViewOffset();
    invalidate();
  }, [camera, width, height, bar, invalidate]);

  useEffect(() => {
    if (request.id === applied.current) return;
    applied.current = request.id;
    if (request.distanceCm && request.distanceCm !== distanceCm) setCamera({ distanceCm: request.distanceCm });
    const d = (request.distanceCm ?? distanceCm) * 10;
    camera.up.set(0, 1, 0);
    camera.position.copy(viewDirection(request.azimuth, request.elevation)).multiplyScalar(d);
    controls.current?.update();
    invalidate();
  }, [request, camera, distanceCm, setCamera, invalidate]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={!spinning}
      enablePan={false}
      enableZoom={false}
      enableDamping
      dampingFactor={0.12}
      minPolarAngle={minPolar}
      maxPolarAngle={maxPolar}
    />
  );
}
