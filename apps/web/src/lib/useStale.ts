import { useMemo } from "react";
import { useStudio } from "@/store";
import { isStale } from "./stale";
import { isTileStale } from "./tileSolve";

/** whether the settings have moved on since the model on screen was generated */
export function useStale(): boolean {
  const design = useStudio((s) => s.design), made = useStudio((s) => s.generatedWith), sil = useStudio((s) => s.model === "sil");
  const tile = useStudio((s) => s.tile.design), tileMade = useStudio((s) => s.tile.madeWith);
  return useMemo(() => (sil ? isStale(design, made) : isTileStale(tile, tileMade)), [sil, design, made, tile, tileMade]);
}
