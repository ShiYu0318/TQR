export type Vec = readonly [number, number, number];
/** opposite corners of a box in scene units, around the point the camera looks at */
export type Box = readonly [Vec, Vec];

/**
 * How much further out to frame a view so that the boxes fit `half` (scene units from the middle to the edge of the free
 * part of the stage). `up` is the camera's up, `toward` points from the model to the camera, both unit vectors. Views
 * straight on a face keep their size, because there the codes are read; the change comes in smoothly on the way to a
 * slanted view, so nothing jumps while the model turns.
 */
export function slantZoom(boxes: readonly Box[], up: Vec, toward: Vec, half: number): number {
  let reach = 0;
  for (const [lo, hi] of boxes) {
    let top = 0, bottom = 0;
    for (let i = 0; i < 3; i++) {
      top += Math.max(lo[i] * up[i], hi[i] * up[i]);
      bottom += Math.min(lo[i] * up[i], hi[i] * up[i]);
    }
    reach = Math.max(reach, top, -bottom);
  }
  const off = Math.acos(Math.min(1, Math.max(...toward.map(Math.abs)))) / (Math.PI / 9); // 1 from 20° off the nearest face
  const t = Math.max(0, Math.min(1, (off - 0.25) / 0.75));
  return 1 + Math.max(0, reach / half - 1) * t * t * (3 - 2 * t);
}
