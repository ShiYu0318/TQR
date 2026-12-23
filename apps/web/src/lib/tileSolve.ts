// From a tile design to the generator's input, and what can be said about it without running the generator.
import QQR, { type MatrixTileSpec, type TileView } from "@tqr/tri-core/tile";
import { msg, UserError } from "@/i18n/message";
import { encodeContent } from "./content";
import { byteLength, qrMatrix, qrVersion } from "./qr";
import { PITCH, TILE_LIMITS, TILE_VIEWS, tileDistanceCm, type TileData, type TileDesign } from "./tile";

export const tilePayloads = (d: TileDesign) => d.content.map((c) => encodeContent(c.type, c.fields));

/** the smallest version all texts fit in, or null when one fits no QR code */
function neededVersion(texts: string[], d: TileDesign): number | null {
  try {
    return Math.max(...texts.map((x) => qrVersion(x, d.level)));
  } catch {
    return null;
  }
}

export interface PreparedTile {
  spec: MatrixTileSpec;
  links: Record<TileView, string>;
}

/** Throws a UserError on bad input. */
export function prepareTile(d: TileDesign): PreparedTile {
  const texts = tilePayloads(d);
  if (texts.some((x) => !x)) throw new UserError(msg("請先填好每個方向的內容。"));
  const needed = neededVersion(texts, d);
  if (needed === null || needed > TILE_LIMITS.version) throw new UserError(msg("有內容太長，超過 QQR 能用的最高版本 {v}。請縮短內容、改用短網址，或降低容錯率。", { v: TILE_LIMITS.version }));
  if (d.version && d.version < needed) throw new UserError(msg("內容需要至少版本 {v}，請選更大的版本或改用自動。", { v: needed }));
  return {
    spec: { qr: texts.map((x) => qrMatrix(x, d.version || needed, d.level)), pitch: PITCH, height: d.height, border: d.border },
    links: Object.fromEntries(TILE_VIEWS.map((v, i) => [v, texts[i]])) as Record<TileView, string>,
  };
}

/**
 * One view's code as its viewer sees it (turned like on the tile, never mirrored): n*n, row 0 at the top, 1 = dark.
 * Read off the tile itself, half way along each cell's floor or wall.
 */
export function tileCode(tile: TileData, view: TileView): { n: number; S: Uint8Array } {
  const { n, border, dims: [X], black } = tile, S = new Uint8Array(n * n), half = PITCH / 2, floor = QQR.DEFAULTS.base;
  // inside a cell: the floor, or the wall that faces this viewer (the south wall faces north)
  const [dx, dy, z] = { T: [half, half, floor], N: [half, 0, floor + 2], S: [half, PITCH - 1, floor + 2], E: [0, half, floor + 2], W: [PITCH - 1, half, floor + 2] }[view];
  const dark = new Uint8Array(X * X);
  for (let k = 0; k < black.length; k += 6) if (black[k + 2] <= z && z < black[k + 5]) for (let x = black[k]; x < black[k + 3]; x++) dark.fill(1, x * X + black[k + 1], x * X + black[k + 4]);
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      const cell = QQR.cellOf(view, r, c, n), i = Math.floor(cell / n), j = cell % n;
      S[r * n + c] = dark[((i + border) * PITCH + dx) * X + (j + border) * PITCH + dy];
    }
  return { n, S };
}

/** the settings reduced to what changes the tile */
const solved = (d: TileDesign) => {
  const texts = tilePayloads(d);
  return JSON.stringify([texts, d.level, d.version || neededVersion(texts, d), d.height, d.border]);
};

/** true when generating again from `design` would give another tile than the one made from `madeWith` */
export const isTileStale = (design: TileDesign, madeWith: TileDesign) => design !== madeWith && solved(design) !== solved(madeWith);

export interface TileBudget {
  /** null when the longest content fits no version the tile can use */
  version: number | null;
  sizeCm: number;
  distanceCm: number;
  longest: { view: TileView; bytes: number };
}

/** what the contents cost before generating; null until one view has content */
export function tileBudget(d: TileDesign, moduleMm: number): TileBudget | null {
  const texts = tilePayloads(d), longest = texts.map((x, i) => ({ view: TILE_VIEWS[i], bytes: byteLength(x) })).reduce((a, b) => (b.bytes > a.bytes ? b : a));
  if (!longest.bytes) return null;
  const needed = neededVersion(texts, d), version = Math.max(needed ?? 40, d.version), side = (17 + 4 * version + 2 * d.border) * moduleMm;
  return { version: version > TILE_LIMITS.version ? null : version, sizeCm: side / 10, distanceCm: tileDistanceCm(side), longest };
}
