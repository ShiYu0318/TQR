import * as Comlink from "comlink";
import type { Spec } from "@tqr/tri-core";
import type { SolverApi } from "@/workers/solver.worker";
import { spawnSolver } from "@/lib/spawn";

/** the run was stopped on purpose, by the viewer or by a newer run */
export class Stopped extends Error {}

let solver: { worker: Worker; api: Comlink.Remote<SolverApi> } | null = null;
/** rejects the run in progress */
let abort: ((why: Error) => void) | null = null;

/** end the worker, and the run in it; the next run starts a fresh one */
function discard(why: Error) {
  solver?.worker.terminate();
  solver = null;
  abort?.(why);
  abort = null;
}

/** stop the run in progress, if any (the solver is one long computation, so only ending its worker can stop it) */
export function stopSolver() {
  if (abort) discard(new Stopped());
}

/** run the solver in its worker, started on first use; rejects when the worker cannot load, crashes or is stopped */
export async function runSolver(spec: Spec): Promise<Awaited<ReturnType<Comlink.Remote<SolverApi>["generate"]>>> {
  stopSolver();
  if (!solver) {
    const worker = spawnSolver();
    solver = { worker, api: Comlink.wrap<SolverApi>(worker) };
    const failed = (e: Event) => solver?.worker === worker && discard(new Error((e as ErrorEvent).message || "worker"));
    worker.addEventListener("error", failed);
    worker.addEventListener("messageerror", failed);
  }
  const { api } = solver;
  return new Promise((resolve, reject) => {
    const mine = (abort = reject);
    const settle = () => abort === mine && (abort = null);
    api.generate(spec).then((out) => (settle(), resolve(out)), (e) => (settle(), reject(e)));
  });
}
