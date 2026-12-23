// Builds the five-view tile off the main thread.
import * as Comlink from "comlink";
import QQR, { type MatrixTileSpec } from "@tqr/tri-core/tile";
import type { TileData } from "@/lib/tile";

const api = {
  generate(spec: MatrixTileSpec): Omit<TileData, "links"> {
    const { n, dims, white, black, params } = QQR.generate(spec);
    return Comlink.transfer({ n, dims, white, black, border: params.border, vox: 5 / params.pitch }, [white.buffer, black.buffer]);
  },
};

export type TileApi = typeof api;
Comlink.expose(api);
