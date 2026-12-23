// Why the view on screen reads nothing, in words a person can act on.
import type { Mode } from "@tqr/tri-core";
import type { Model } from "@/store";
import { VIEW_TOL, dirOf } from "@/three/live";

export interface ViewState {
  model: Model;
  azimuth: number;
  elevation: number;
  distanceCm: number;
  /** the distance from which this sculpture's silhouettes read */
  needCm: number;
  /** what the sculpture was generated as */
  mode: Mode;
  /** whether each view passed its check */
  ok: boolean[];
}

/** `turn`: this is no reading direction at all, so there is nothing wrong, only somewhere to turn to */
export interface ScanHint {
  turn?: boolean;
  reason: string;
  vars?: Record<string, number>;
}

// where the tile reads in simulation: the top code near the vertical, each side code from straight in front of its side
const TOP_FROM = 75, SIDE = [35, 55], SIDE_TURN = 10;
const NEAR = Math.cos((20 * Math.PI) / 180);

export function scanHint(v: ViewState): ScanHint {
  const dir = dirOf(v.azimuth, v.elevation);
  if (v.model === "tile") {
    const turned = Math.abs(((v.azimuth + 45) % 90) - 45), inRange = v.elevation >= TOP_FROM || (v.elevation >= SIDE[0] && v.elevation <= SIDE[1] && turned <= SIDE_TURN);
    return inRange ? { reason: "換個角度或距離試試" } : { turn: true, reason: "轉到正上方，或從四邊往下斜 35° 到 55° 看（模擬範圍），即可讀碼" };
  }
  // top, front and side, each read from both ends of its axis
  const facing = [dirOf(0, 90), dirOf(0, 0), dirOf(90, 0)].map((d) => Math.abs(d.dot(dir)));
  if (v.mode !== "3qr" && facing[2] > NEAR) return { reason: v.mode === "2qr_wall" ? "這一面是牆，不是 QR" : "這一面是 Logo，不是 QR" };
  const view = facing.findIndex((d) => d > VIEW_TOL);
  if (view < 0) return { turn: true, reason: v.mode === "3qr" ? "轉到上、前、側面即可讀碼" : "轉到上面或前面即可讀碼" };
  if (v.distanceCm < v.needCm) return { reason: "剪影要從約 {m} m 外看才讀得到", vars: { m: Math.ceil(v.needCm / 50) / 2 } };
  if (v.ok[view] === false) return { reason: "這個方向沒有通過檢查，原因見檢查結果" };
  return { reason: "把這一面轉正；支架太粗也會擋住讀碼" };
}
