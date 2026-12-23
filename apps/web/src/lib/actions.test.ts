// Generations can fail, be cancelled and overtake each other; the page must never stay busy or show an old result.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Result } from "@tqr/tri-core";
import { say } from "@/i18n/message";
import { useStudio } from "@/store";

type Out = { ok: true; result: Result } | { ok: false; error: string };
const runs: { resolve(o: Out): void; reject(e: Error): void }[] = [];
vi.mock("./solverClient", () => ({
  stopSolver: vi.fn(),
  runSolver: vi.fn(() => new Promise<Out>((resolve, reject) => runs.push({ resolve, reject }))),
}));
import { runSolver, stopSolver } from "./solverClient";
import { cancelGenerate, generate } from "./actions";

const result = (n: number) => ({ n, version: (n - 17) / 4, V: new Uint8Array(0) }) as unknown as Result;
const s = () => useStudio.getState();

beforeEach(() => {
  runs.length = 0;
  vi.clearAllMocks();
  useStudio.setState(useStudio.getInitialState());
});

describe("generate", () => {
  it("shows the newest run only, whatever order they finish in", async () => {
    const a = generate(), b = generate();
    runs[1].resolve({ ok: true, result: result(29) });
    await b;
    runs[0].resolve({ ok: true, result: result(21) });
    await a;
    expect(s().result?.n).toBe(29);
    expect(s().busy).toBe(false);
  });
  it("an old run that ends does not clear the busy state of the new one", async () => {
    const a = generate();
    void generate();
    runs[0].reject(new Error("stopped"));
    await a;
    expect(s().busy).toBe(true);
    expect(s().message).toBeNull();
  });
  it("clears busy with a message when the worker crashes or cannot load", async () => {
    const a = generate();
    expect(s().busy).toBe(true);
    runs[0].reject(new Error("worker"));
    await a;
    expect(s().busy).toBe(false);
    expect(say(s().message)).toContain("無法載入");
  });
  it("reports a solver error", async () => {
    const a = generate();
    runs[0].resolve({ ok: false, error: "LOGO_TOO_LARGE:0:9:4:1" });
    await a;
    expect(say(s().message)).toContain("Logo 太大：前方");
  });
  it("cancel stops the worker and keeps the previous model", async () => {
    s().setResult(result(25), ["x"], s().design);
    const a = generate();
    cancelGenerate();
    expect(stopSolver).toHaveBeenCalledTimes(2);
    expect(s().busy).toBe(false);
    runs[0].resolve({ ok: true, result: result(21) });
    await a;
    expect(s().result?.n).toBe(25);
  });
  it("asks before a long solve on load, and starts a short one", async () => {
    s().setContent(0, { type: "url", fields: { url: "https://example.com/" + "a".repeat(300) } });
    await generate({ ask: true });
    expect(runSolver).not.toHaveBeenCalled();
    expect(s().ask).toBe(true);
    void generate(); // the viewer said yes
    expect(s().ask).toBe(false);
    expect(runSolver).toHaveBeenCalledTimes(1);
    useStudio.setState(useStudio.getInitialState());
    void generate({ ask: true });
    expect(runSolver).toHaveBeenCalledTimes(2);
  });
});
