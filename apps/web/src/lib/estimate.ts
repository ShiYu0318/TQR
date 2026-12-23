import type { Method } from "@tqr/tri-core";

// Seconds the solver takes with bridging, measured on one laptop core at level H. Roughly exponential in between.
const MEASURED: [version: number, seconds: number][] = [[3, 1], [6, 2], [11, 20], [15, 65], [20, 240]];

/** rough solve time in seconds; the methods without bridging are more than ten times faster */
export function estimateSeconds(version: number, method: Method): number {
  let i = 1;
  while (i < MEASURED.length - 1 && version > MEASURED[i][0]) i++;
  const [v0, s0] = MEASURED[i - 1], [v1, s1] = MEASURED[i];
  const s = s0 * Math.pow(s1 / s0, (version - v0) / (v1 - v0));
  return method.startsWith("bridge") ? s : s / 10;
}

/** a solve this long is not started without asking */
export const LONG_SOLVE_S = 15;
