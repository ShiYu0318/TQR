import { afterEach, expect, it, vi } from "vitest";
import type { Spec } from "@tqr/tri-core";

/** answers comlink calls like the solver worker would, when told to */
class FakeWorker extends EventTarget {
  static all: FakeWorker[] = [];
  terminated = false;
  calls: { id: string }[] = [];
  constructor() {
    super();
    FakeWorker.all.push(this);
  }
  postMessage(m: { id: string }) {
    this.calls.push(m);
  }
  answer(value: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data: { id: this.calls.at(-1)!.id, type: "RAW", value } }));
  }
  terminate() {
    this.terminated = true;
  }
}
vi.mock("@/lib/spawn", () => ({ spawnSolver: () => new FakeWorker() }));
import { runSolver, Stopped, stopSolver } from "./solverClient";

const spec = {} as Spec, workers = FakeWorker.all;
afterEach(() => {
  stopSolver();
});

it("reuses the worker, and replaces it after a stop or a crash", async () => {
  const a = runSolver(spec);
  workers[0].answer({ ok: false, error: "x" });
  expect(await a).toEqual({ ok: false, error: "x" });
  stopSolver(); // nothing is running: the worker stays
  expect(workers[0].terminated).toBe(false);

  const b = runSolver(spec);
  expect(workers).toHaveLength(1);
  stopSolver();
  await expect(b).rejects.toBeInstanceOf(Stopped);
  expect(workers[0].terminated).toBe(true);

  const c = runSolver(spec);
  expect(workers).toHaveLength(2);
  workers[1].dispatchEvent(new Event("error")); // the script failed to load
  await expect(c).rejects.toThrow();

  const d = runSolver(spec);
  expect(workers).toHaveLength(3);
  workers[2].answer({ ok: false, error: "y" });
  expect(await d).toEqual({ ok: false, error: "y" });
});
