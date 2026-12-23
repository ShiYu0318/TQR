// Types for the five-view tile generator in src/js/qqr_core.js. QR matrices are flat n*n arrays indexed r*n + c, row 0 at
// the top of what that viewer sees, 1 = dark. Cells are indexed i*n + j with i = east and j = north. Voxels are x = east,
// y = north, z = up from the underside. Colours: 0 empty, 1 white, 2 black.
import type { Level } from "./index.js";

/** T from straight above; the others by the side the viewer stands on */
export type TileView = "T" | "N" | "E" | "S" | "W";
export type PerView<X> = Record<TileView, X>;
export type Five<X> = [X, X, X, X, X];

/** n*n matrix of the text; version 0 asks for the smallest version that fits */
export type Encoder = (text: string, level: Level, version: number) => Uint8Array;

export interface TileParams {
  /** voxels per module (default 12) */
  pitch: number;
  /** wall height in voxels, without its one-voxel cap (default 10) */
  height: number;
  /** wall skin in voxels; the wall between two cells is two skins thick (default 1) */
  skin: number;
  /** quiet zone in modules (default 4) */
  border: number;
  /** white base under the floor in voxels (default 3) */
  base: number;
  /** module size in mm (default 5); one voxel is moduleMm / pitch */
  moduleMm: number;
  /** print layer height in mm, for the layer estimate (default 0.2) */
  layerMm: number;
  /** weight of function patterns in the wall-top vote (default 20) */
  funcWeight: number;
  /** false paints every wall top black instead of voting */
  vote?: boolean;
}

interface TileOptions extends Partial<TileParams> {
  /** false keeps every code upright instead of lining up the function patterns */
  align?: boolean;
}

/** Five ready matrices of one version, in the order T N E S W. */
export interface MatrixTileSpec extends TileOptions {
  qr: Uint8Array[];
  links?: string[];
}

/** Five texts in the order T N E S W, encoded here and brought to one version. */
export interface TextTileSpec extends TileOptions {
  qr?: undefined;
  texts: string[];
  encode: Encoder;
  /** default "H" */
  level?: Level;
  /** default: the largest version any text needs */
  version?: number;
  links?: string[];
}

export type TileSpec = MatrixTileSpec | TextTileSpec;

export interface TileViewInfo {
  link: string;
  /** where the viewer stands, degrees from north towards east */
  azimuth: number;
  /** degrees above the table: 90 for the top view, 40 for the sides */
  elevation: number;
  /** quarter turns counter-clockwise of the code as this viewer sees it */
  rotation: number;
  /** cell -> module index in the matrix passed in */
  cellModule: Int32Array;
  /** 1 where this view shows the cell dark */
  cellDark: Uint8Array;
}

export interface TileStats {
  sizeMm: [number, number, number];
  /** print layers at layerMm */
  layers: number;
  skinMm: number;
  whiteCm3: number;
  blackCm3: number;
  whiteBoxes: number;
  blackBoxes: number;
}

export interface TileResult {
  n: number;
  version: number;
  params: TileParams;
  /** voxel size in mm */
  vox: number;
  /** size in voxels, base included */
  dims: [number, number, number];
  /** colour per column, index x * dims[0] + y: the floor voxel, every wall voxel above it, and the cap voxel */
  layers: { floor: Uint8Array; wall: Uint8Array; cap: Uint8Array };
  /** the two filaments as flat [x0, y0, z0, x1, y1, z1, ...] boxes in voxels, disjoint and complete */
  white: Int32Array;
  black: Int32Array;
  views: PerView<TileViewInfo>;
  /** 1 on cells that hold a function pattern */
  funcCell: Uint8Array;
  stats: TileStats;
  ms: number;
}

/** The shape of apps/web/src/data/tile.json. */
export interface TileJson {
  /** voxel size in mm for 5 mm modules, whatever moduleMm was */
  vox: number;
  dims: [number, number, number];
  white: number[];
  black: number[];
  links: PerView<string>;
}

export interface Qqr {
  setTables(tables: unknown): void;
  readonly VIEWS: readonly ["T", "N", "E", "S", "W"];
  readonly DEFAULTS: Readonly<Omit<TileParams, "vote">>;
  /** the cell that shows module (r, c) of a view's image */
  cellOf(view: TileView, r: number, c: number, n: number): number;
  functionMask(n: number): Uint8Array;
  alignRotations(n: number): PerView<number>;
  /** encode five texts at one version; throws "TILE_VERSION_TOO_SMALL:<needed>" */
  matrices(texts: string[], encode: Encoder, level: Level, version?: number): Uint8Array[];
  /**
   * Throws an Error whose message is TILE_NEEDS_FIVE, TILE_BAD_MATRIX, TILE_VERSIONS_DIFFER, TILE_BAD_PARAM:<name> or
   * TILE_VERSION_TOO_SMALL:<needed>, or whatever the encoder throws.
   */
  generate(spec: TileSpec): TileResult;
  /** every voxel, index (x * dims[0] + y) * Z + z; withBase false leaves the base out */
  voxels(r: TileResult, withBase?: boolean): Uint8Array;
  toTileData(r: TileResult): TileJson;
}

declare const QQR: Qqr;
export default QQR;
