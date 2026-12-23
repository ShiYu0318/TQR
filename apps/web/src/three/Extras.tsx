import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { CASING_COLOUR } from "@/lib/export/casing";
import { STAND_COLOUR, type StandPlan } from "@/lib/export/stand";
import { SILHOUETTE } from "./Sculpture";

const unit = new THREE.BoxGeometry(1, 1, 1);
const edges = new THREE.EdgesGeometry(unit);
const standLit = new THREE.MeshLambertMaterial({ color: 0xffffff });
const STAND = new THREE.Color(STAND_COLOUR);
/** the marks are the same material as the frame; on screen they are darker so they can be read from above */
const MARK = new THREE.Color("#2b3138");

/** centre and size, in scene units, of box i of a list in the sculpture's axes; `half`: half its side in mm */
function place(boxes: ArrayLike<number>, i: number, scale: number, half: number) {
  const [x0, y0, z0, x1, y1, z1] = [0, 1, 2, 3, 4, 5].map((k) => boxes[6 * i + k] * scale);
  return {
    centre: [(x0 + x1) / 2 - half, (z0 + z1) / 2 - half, half - (y0 + y1) / 2] as [number, number, number],
    size: [x1 - x0, z1 - z0, y1 - y0] as [number, number, number],
  };
}

/** the stand: solid, and as black as the sculpture for a scanner (its name tells <Scanner/>) */
function Stand({ plan, half, black }: { plan: StandPlan; half: number; black: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate), count = plan.boxes.length / 6;
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const { centre, size } = place(plan.boxes, i, plan.scale, half);
      mesh.current!.setMatrixAt(i, m.compose(p.set(...centre), q, s.set(...size)));
      mesh.current!.setColorAt(i, i < plan.marksFrom ? STAND : MARK);
    }
    mesh.current!.instanceColor!.needsUpdate = true;
    mesh.current!.instanceMatrix.needsUpdate = true;
    mesh.current!.computeBoundingSphere();
    invalidate();
  }, [plan, half, count, invalidate]);
  return <instancedMesh key={count} name="stand" ref={mesh} args={[unit, undefined, count]} material={black ? SILHOUETTE : standLit} />;
}

/** something clear: a faint box with its edges drawn, left out of every scan */
function Ghost({ box, scale, half, colour, opacity }: { box: number[]; scale: number; half: number; colour: string; opacity: number }) {
  const { centre, size } = place(box, 0, scale, half);
  const [fill, line] = useMemo(
    () => [new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false }), new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity: 0.8 })],
    [colour, opacity],
  );
  useEffect(() => () => [fill, line].forEach((m) => m.dispose()), [fill, line]);
  return (
    <group name="ghost" position={centre} scale={size}>
      <mesh geometry={unit} material={fill} />
      <lineSegments geometry={edges} material={line} />
    </group>
  );
}

interface Props {
  stand: StandPlan | null;
  /** wall of the clear casing in mm, 0 for none */
  casingMm: number;
  /** side of the sculpture in mm */
  side: number;
  backlit: boolean;
}

/** The parts added for printing. In the backlit look the light panel is left out: there everything behind is light. */
export function Extras({ stand, casingMm, side, backlit }: Props) {
  const block = useMemo(() => [-casingMm, -casingMm, -casingMm, side + casingMm, side + casingMm, side + casingMm], [casingMm, side]);
  return (
    <>
      {stand && <Stand plan={stand} half={side / 2} black={backlit} />}
      {stand?.panel && !backlit && <Ghost box={stand.panel} scale={stand.scale} half={side / 2} colour="#fff6d6" opacity={0.3} />}
      {casingMm > 0 && <Ghost box={block} scale={1} half={side / 2} colour={backlit ? "#5b7f99" : CASING_COLOUR} opacity={0.08} />}
    </>
  );
}
