import { useMemo } from "react";
import { useStudio } from "@/store";
import { isStale } from "./stale";

/** whether the settings have moved on since the sculpture on screen was generated */
export function useStale(): boolean {
  const design = useStudio((s) => s.design), made = useStudio((s) => s.generatedWith), sil = useStudio((s) => s.model === "sil");
  return useMemo(() => sil && isStale(design, made), [sil, design, made]);
}
