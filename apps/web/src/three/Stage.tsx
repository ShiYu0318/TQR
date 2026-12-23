import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useStudio } from "@/store";
import { placeholder } from "@/lib/solve";
import { Backdrop } from "./Backdrop";
import { CameraRig } from "./CameraRig";
import { casingWall, standFor } from "@/lib/extras";
import type { Box } from "@/lib/slantZoom";
import { Extras } from "./Extras";
import { Sculpture } from "./Sculpture";
import { Tile, tileFootprint } from "./Tile";
import { publishLive } from "./live";
import { SpinDriver } from "./SpinDriver";
import { Scanner } from "./Scanner";
import { Film } from "./Film";
import { useT } from "@/i18n";

/** hands the camera to the overlays every frame (see live.ts) */
function LiveCamera() {
  useFrame(({ camera }) => publishLive(camera));
  return null;
}

/** the canvas draws only when asked; any change to the studio state asks for a frame (several in one frame count once) */
function RedrawOnChange() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => useStudio.subscribe(() => invalidate()), [invalidate]);
  return null;
}

// three.js now measures light in physical units; × π gives the legacy brightness the colours were tuned for
const LEGACY = Math.PI;

/** a light that rides with the camera, so the face you look at is never in shadow */
function HeadLight() {
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const light = new THREE.DirectionalLight(0xffffff, 0.45 * LEGACY);
    light.position.set(0, 0, 1);
    camera.add(light, light.target);
    scene.add(camera);
    invalidate();
    return () => void camera.remove(light, light.target);
  }, [camera, scene, invalidate]);
  return null;
}

/** The 3D view, drawn on demand: while nothing moves or changes it costs nothing. Lengths are in mm. */
export function Stage() {
  const t = useT();
  const result = useStudio((s) => s.result);
  const model = useStudio((s) => s.model);
  const moduleMm = useStudio((s) => s.moduleMm.sil);
  const tileModel = useStudio((s) => s.tile.model);
  const tileMm = useStudio((s) => s.moduleMm.tile);
  const strut = useStudio((s) => s.design.strut);
  const chosen = useStudio((s) => s.look), display = useStudio((s) => s.display);
  // on display the codes have to read, and only the silhouette does
  const look = useMemo(() => (display && model === "sil" ? { ...chosen, look: "sil" as const } : chosen), [chosen, display, model]);
  const unconnected = useStudio((s) => s.generatedWith?.method === "free");
  // cylinders and spheres only for unconnected sculptures (they touch along lines or points)
  const shape = !unconnected && (look.shape === "cylinder" || look.shape === "sphere") ? "cube" : look.shape;
  const shown = useMemo(() => result ?? placeholder(), [result]);
  const print = useStudio((s) => s.print);
  const stand = useMemo(() => standFor(result, strut / 100, moduleMm, print), [result, strut, moduleMm, print]);
  const casing = casingWall(result, print);
  const footprint = tileFootprint(tileModel, tileMm);
  const tile = model === "tile";
  // framed around the sculpture's centre, with room for a stand or a casing
  const side = shown.n * moduleMm, reach = stand ? Math.max(...stand.lo.map((x) => -x * stand.scale), stand.hi[0] * stand.scale - side, stand.hi[1] * stand.scale - side) : 0;
  const size = tile ? footprint[0] : Math.max((side + 2 * casing) * 1.25, stand ? (side + 2 * reach) * 1.2 : 0);
  const keep = useMemo<Box[]>(() => {
    if (!stand || tile) return [];
    const box = ([x0, y0, z0, x1, y1, z1]: number[]): Box => {
      const at = (v: number) => v * stand.scale - side / 2; // the sculpture's axes to the scene's
      return [[at(x0), at(z0), -at(y1)], [at(x1), at(z1), -at(y0)]];
    };
    return [box([...stand.lo, ...stand.hi]), ...(stand.panel && look.look !== "sil" ? [box(stand.panel)] : [])];
  }, [stand, tile, side, look.look]);
  return (
    <Canvas
      className="block h-full w-full touch-none"
      flat
      frameloop="demand"
      gl={{ antialias: true }}
      dpr={[1, 2]}
      camera={{ position: [0, 0, -6000], fov: 1, near: 1, far: 10000 }}
      aria-label={t("可拖曳旋轉的 3D 模型")}
    >
      <hemisphereLight args={[0xffffff, 0x55605a, 0.55 * LEGACY]} />
      <directionalLight position={[0.3, 1, -0.2]} intensity={0.55 * LEGACY} />
      <HeadLight />
      <Backdrop backdrop={look.backdrop} backlit={model === "sil" && look.look === "sil"} floor={look.floor} model={model} size={size} footprint={footprint} />
      {tile ? (
        <Tile tile={tileModel} moduleMm={tileMm} dark={look.colors.dark} light={look.colors.light} />
      ) : (
        <>
          <Sculpture result={shown} moduleMm={moduleMm} strutWidth={strut / 100} look={look.look} colors={look.colors} shape={shape} />
          <Extras stand={stand} casingMm={casing} side={side} backlit={look.look === "sil"} />
        </>
      )}
      {/* the tile is never seen from under the table */}
      <CameraRig size={size} keep={keep} minPolar={0.001} maxPolar={tile ? Math.PI / 2 - 0.02 : Math.PI - 0.001} />
      <SpinDriver />
      <Scanner backlitForScan={model === "sil" && look.look !== "sil"} modules={tile ? tileModel.n : shown.n} />
      <Film size={size} />
      <LiveCamera />
      <RedrawOnChange />
    </Canvas>
  );
}
