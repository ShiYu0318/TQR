// The tile's own run: newest wins, cancelling keeps the old tile, and the demo needs no worker.
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as Comlink from "comlink";
import { say } from "@/i18n/message";
import { useStudio } from "@/store";
import { TILE, TILE_DEMO } from "./tile";

interface Fake { onerror: (() => void) | null; terminated: boolean; finish(n: number): void; fail(e: Error): void; generate(): Promise<unknown>; terminate(): void }
const workers: Fake[] = [];
let refused = false;
vi.mock("./spawn", () => ({
  spawnTiler: () => {
    if (refused) throw new Error("refused");
    let finish!: (x: unknown) => void, fail!: (e: Error) => void;
    const answer = new Promise((a, b) => ((finish = a), (fail = b)));
    const w: Fake = { onerror: null, terminated: false, finish: (n) => finish({ ...TILE, n, links: undefined }), fail, generate: () => answer, terminate: () => void (w.terminated = true) };
    workers.push(w);
    return w;
  },
}));
vi.mock("comlink", () => ({ wrap: (w: unknown) => w }) as unknown as typeof Comlink);
import { cancelTile, generateTile, syncTile } from "./tileActions";

const s = () => useStudio.getState();
const edit = (url: string) => s().setTileDesign({ content: [{ type: "url", fields: { url } }, ...TILE_DEMO.content.slice(1)] });
beforeEach(() => {
  workers.length = 0;
  useStudio.setState(useStudio.getInitialState());
});

describe("generateTile", () => {
  it("shows the new tile with its texts, and the newest run only", async () => {
    edit("https://a.tw/1");
    const a = generateTile();
    expect(s().tile.busy).toBe(true);
    edit("https://a.tw/2");
    const b = generateTile();
    expect(workers[0].terminated || workers.length === 2).toBe(true);
    workers[0].finish(21);
    await a;
    expect(s().tile.busy).toBe(true);
    workers[1].finish(33);
    await b;
    expect(s().tile).toMatchObject({ busy: false, message: null, model: { n: 33, links: { T: "https://a.tw/2", N: TILE.links.N } } });
    expect(s().tile.madeWith).toBe(s().tile.design);
    expect(workers.every((w) => w.terminated)).toBe(true);
  });
  it("cancelling stops the worker and keeps the tile that was there", async () => {
    edit("https://a.tw/1");
    const a = generateTile();
    cancelTile();
    await a;
    expect(workers[0].terminated).toBe(true);
    expect(s().tile).toMatchObject({ busy: false, model: TILE });
  });
  it("says when the worker cannot load, fails, or the contents are incomplete", async () => {
    edit("https://a.tw/1");
    let run = generateTile();
    workers[0].onerror!();
    await run;
    expect(say(s().tile.message)).toContain("無法載入");
    run = generateTile();
    workers[1].fail(new Error("TILE_BAD_MATRIX"));
    await run;
    expect(say(s().tile.message)).toContain("TILE_BAD_MATRIX");
    expect(s().tile.busy).toBe(false);
    edit("");
    await generateTile();
    expect(say(s().tile.message)).toContain("請先填好");
    expect(workers).toHaveLength(2);
  });
  it("does not stay busy when no worker can be started", async () => {
    refused = true;
    edit("https://a.tw/1");
    await generateTile();
    refused = false;
    expect(s().tile.busy).toBe(false);
    expect(say(s().tile.message)).toContain("refused");
  });
  it("needs no worker for the demo, and syncs only when the settings differ", async () => {
    syncTile();
    await generateTile();
    expect(workers).toHaveLength(0);
    edit("https://a.tw/1");
    syncTile();
    expect(workers).toHaveLength(1);
    expect(s().tile.busy).toBe(true);
  });
  it("leaves the sculpture's run and messages alone", async () => {
    s().setBusy(true);
    edit("https://a.tw/1");
    const a = generateTile();
    cancelTile();
    await a;
    expect(s().busy).toBe(true);
  });
});
