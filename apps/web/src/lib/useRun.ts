import { useStudio } from "@/store";
import { msg } from "@/i18n/message";
import { cancelGenerate, generate } from "./actions";
import { cancelTile, generateTile } from "./tileActions";

const CANCELLED = msg("已取消這次生成。");
const SCULPTURE = { start: () => void generate({ iso: true }), cancel: () => cancelGenerate(CANCELLED) };
const FIVE_VIEW = { start: () => void generateTile(), cancel: () => cancelTile(CANCELLED) };

/** the generation of the model on screen: its state, and how to start and cancel it */
export function useRun() {
  const tile = useStudio((s) => s.model === "tile");
  const busy = useStudio((s) => (tile ? s.tile.busy : s.busy));
  const since = useStudio((s) => (tile ? s.tile.since : s.busySince));
  const message = useStudio((s) => (tile ? s.tile.message : s.message));
  return { busy, since, message, ...(tile ? FIVE_VIEW : SCULPTURE) };
}
