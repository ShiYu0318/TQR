import type { Plugin } from "vite";

/** Makes src/js/tri_core.js and qqr_core.js importable as ES modules (appends their default exports). */
export function triCore(): Plugin;
