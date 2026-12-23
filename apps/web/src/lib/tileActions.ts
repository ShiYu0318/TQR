// Generating the tile on screen: in a worker of its own, which can be stopped, and separate from the sculpture's run.
import * as Comlink from "comlink";
import type { MatrixTileSpec } from "@tqr/tri-core/tile";
import type { TileApi } from "@/workers/tile.worker";
import { useStudio } from "@/store";
import { UserError, msg, type Message } from "@/i18n/message";
import { spawnTiler } from "@/lib/spawn";
import { TILE, TILE_DEMO, tileDistanceCm, tileSideMm, type TileData, type TileDesign } from "./tile";
import { isTileStale, prepareTile, type PreparedTile } from "./tileSolve";

/** ends the run in progress */
let stop: (() => void) | null = null;

/** resolves to null when the run was stopped */
function runTiler(spec: MatrixTileSpec): Promise<Omit<TileData, "links"> | null> {
  const worker = spawnTiler();
  return new Promise<Omit<TileData, "links"> | null>((resolve, reject) => {
    stop = () => resolve(null);
    worker.onerror = () => reject(new UserError(msg("計算程式沒有回應或無法載入。請重新整理頁面後再試一次。")));
    Comlink.wrap<TileApi>(worker).generate(spec).then(resolve, reject);
  }).finally(() => worker.terminate());
}

const errorText = (e: unknown): Message => (e instanceof UserError ? e.text : msg("生成失敗：{e}", { e: String((e as Error)?.message ?? e).split("\n")[0] }));

function showTile(model: TileData, madeWith: TileDesign) {
  const s = useStudio.getState(), mm = s.moduleMm.tile, cm = tileDistanceCm(tileSideMm(model, mm));
  // follow the new size, unless the viewer (or a shared view) chose another distance
  if (s.model === "tile" && s.camera.distanceCm === tileDistanceCm(tileSideMm(s.tile.model, mm))) s.setCamera({ distanceCm: cm });
  s.setTile({ model, madeWith, busy: false, message: null });
  s.resetFound("tile");
}

/** make the tile from the settings on screen; a run still going is replaced */
export async function generateTile() {
  cancelTile();
  const { tile, setTile } = useStudio.getState(), { design } = tile;
  if (!isTileStale(design, TILE_DEMO)) return showTile(TILE, design); // ready made
  let prepared: PreparedTile;
  try {
    prepared = prepareTile(design);
  } catch (e) {
    return setTile({ message: errorText(e) });
  }
  setTile({ busy: true, since: Date.now() });
  let mine = stop;
  try {
    const run = runTiler(prepared.spec); // throws where workers are not allowed
    mine = stop;
    const made = await run;
    if (made && stop === mine) showTile({ ...made, links: prepared.links }, design);
  } catch (e) {
    if (stop === mine) setTile({ busy: false, message: errorText(e) });
  } finally {
    if (stop === mine) stop = null;
  }
}

/** stop the run in progress and keep the tile that was there before */
export function cancelTile(message: Message | null = null) {
  stop?.();
  stop = null;
  useStudio.getState().setTile({ busy: false, message });
}

/** after a draft, a link or a saved design replaced the settings: bring the tile up to date when it differs */
export function syncTile() {
  const { design, madeWith } = useStudio.getState().tile;
  if (isTileStale(design, madeWith)) void generateTile();
  else cancelTile();
}
