// One body from several parts, for the formats that hold only one (STL, OBJ).
import type { Part } from "./mesh";

/** all boxes on the finest of the parts' grids; the steps of the others are whole multiples of it */
export function fuse(parts: Part[], name = "tqr"): Part {
  const scale = Math.min(...parts.map((p) => p.scale));
  const boxes = parts.flatMap((p) => {
    const k = Math.round(p.scale / scale);
    if (Math.abs(p.scale / scale - k) > 1e-6) throw new Error("parts on unrelated grids");
    return Array.from(p.boxes, (x) => x * k);
  });
  return { ...parts[0], name, boxes: Int32Array.from(boxes), scale };
}
