// The QQR five-view egg-crate tile: what it is made from, what is shown, and the ready-made demo every visit starts with.
import type { Level } from "@tqr/tri-core";
import type { TileView } from "@tqr/tri-core/tile";
import type { Content } from "@/store";
import type { Values } from "./content";
import type { Message } from "@/i18n/message";
import data from "@/data/tile.json";

/** two filament box lists and the five texts they show */
export interface TileData {
  /** voxel size in mm for 5 mm modules */
  vox: number;
  dims: [number, number, number];
  /** boxes as flat [x0, y0, z0, x1, y1, z1, ...] in voxels */
  white: ArrayLike<number>;
  black: ArrayLike<number>;
  links: Record<TileView, string>;
  /** modules along one side of each code, and the light modules around it */
  n: number;
  border: number;
}

export interface TileDesign {
  /** in the order of TILE_VIEWS */
  content: Content[];
  level: Level;
  /** 0 = the smallest version that fits all five */
  version: number;
  /** wall height in voxels, PITCH of them to a module */
  height: number;
  /** light modules around the code */
  border: number;
}

export interface TileState {
  design: TileDesign;
  /** per view, what was typed into the content types it had before */
  typed: Record<string, Values>[];
  /** the tile on screen, and the design it was made from */
  model: TileData;
  madeWith: TileDesign;
  busy: boolean;
  /** when the current generation started (ms) */
  since: number;
  message: Message | null;
}

export const TILE_VIEWS: readonly TileView[] = ["T", "N", "E", "S", "W"];
export const TILE_VIEW_NAMES: Record<TileView, string> = { T: "俯視", N: "北面", E: "東面", S: "南面", W: "西面" };

/** voxels per module */
export const PITCH = 12;

export const TILE: TileData = { ...(data as unknown as TileData), n: 29, border: 4 };

export const TILE_DEMO: TileDesign = {
  content: TILE_VIEWS.map((v) => ({ type: "url", fields: { url: TILE.links[v] } })),
  level: "H", version: 0, height: 10, border: 4,
};

export const tileStart = (): TileState => ({
  design: TILE_DEMO, typed: TILE_VIEWS.map(() => ({})), model: TILE, madeWith: TILE_DEMO, busy: false, since: 0, message: null,
});

/** what the settings allow: all of it reads in the simulated view, while lower walls or a narrower border start to fail */
export const TILE_LIMITS = { version: 10, height: [8, 12], border: [4, 8] } as const;

/** side length with its light border, in mm */
export const tileSideMm = (tile: Pick<TileData, "dims" | "vox">, moduleMm: number) => (tile.dims[0] * tile.vox * moduleMm) / 5;

/** a comfortable phone distance: 30 cm for the demo's 18.5 cm, and in proportion for other sizes */
export const tileDistanceCm = (sideMm: number) => Math.round((30 * sideMm) / 185);
