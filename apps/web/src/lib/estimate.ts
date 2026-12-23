import type { Method } from "@tqr/tri-core";

// Seconds the solver takes with bridging at level H: twice what an Apple M5 needs, to allow for slower devices.
// Roughly exponential in between.
const MEASURED: [version: number, seconds: number][] = [[3, 0.3], [6, 0.7], [11, 4], [15, 12.5], [20, 38]];
/** share of that time the methods without bridging take, rounded up */
const SHARE: Partial<Record<Method, number>> = { free: 0.5, strut: 0.1, dust: 0.1 };

/** rough solve time in seconds */
export function estimateSeconds(version: number, method: Method): number {
  let i = 1;
  while (i < MEASURED.length - 1 && version > MEASURED[i][0]) i++;
  const [v0, s0] = MEASURED[i - 1], [v1, s1] = MEASURED[i];
  const s = s0 * Math.pow(s1 / s0, (version - v0) / (v1 - v0));
  return s * (SHARE[method] ?? 1);
}

/** a solve this long is not started without asking */
export const LONG_SOLVE_S = 15;
