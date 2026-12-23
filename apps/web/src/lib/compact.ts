import { useSyncExternalStore } from "react";

/** the one-column layout of index.css: the stage controls sit under the canvas instead of over it */
const QUERY = "(max-width: 900px)";

export const isCompact = () => typeof matchMedia !== "undefined" && matchMedia(QUERY).matches;

export function useCompact(): boolean {
  return useSyncExternalStore((changed) => {
    const m = matchMedia(QUERY);
    m.addEventListener("change", changed);
    return () => m.removeEventListener("change", changed);
  }, isCompact);
}
