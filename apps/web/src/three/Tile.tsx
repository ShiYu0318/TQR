import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { tileSideMm, type TileData } from "@/lib/tile";
import { tilePoint } from "./geometry";

const unit = new THREE.BoxGeometry(1, 1, 1);

/** one filament's boxes as an instanced mesh; the tile lies on the table, its underside at y = 0 */
function Filament({ tile, boxes, colour }: { tile: TileData; boxes: ArrayLike<number>; colour: string }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const material = useMemo(() => new THREE.MeshLambertMaterial(), []);
  useEffect(() => () => material.dispose(), [material]);
  const count = boxes.length / 6;
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const { vox } = tile, m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
    for (let i = 0; i < count; i++) {
      const [x0, y0, z0, x1, y1, z1] = [0, 1, 2, 3, 4, 5].map((k) => boxes[i * 6 + k]);
      p.set(...tilePoint(tile, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
      s.set((x1 - x0) * vox, (z1 - z0) * vox, (y1 - y0) * vox);
      mesh.current!.setMatrixAt(i, m.compose(p, q, s));
    }
    mesh.current!.instanceMatrix.needsUpdate = true;
    mesh.current!.computeBoundingSphere();
    invalidate();
  }, [tile, boxes, count, invalidate]);
  useLayoutEffect(() => {
    material.color.set(colour);
    invalidate();
  }, [material, colour, invalidate]);
  return <instancedMesh ref={mesh} args={[unit, material, count]} />;
}

/** The QQR five-view egg-crate tile in two filaments. The data is drawn at 5 mm per module; scale sets the real size. */
export function Tile({ tile, moduleMm, dark, light }: { tile: TileData; moduleMm: number; dark: string; light: string }) {
  return (
    <group scale={moduleMm / 5}>
      <Filament tile={tile} boxes={tile.white} colour={light} />
      <Filament tile={tile} boxes={tile.black} colour={dark} />
    </group>
  );
}

/** tile footprint (mm) at this module size: width along x, depth along y */
export function tileFootprint(tile: TileData, moduleMm: number): [number, number] {
  const side = tileSideMm(tile, moduleMm);
  return [side, side];
}
