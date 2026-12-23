// The tile's settings: the demo they start from, what the generator gets, and when the tile on screen is out of date.
import QQR, { type TileView } from "@tqr/tri-core/tile";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { beforeAll, describe, expect, it } from "vitest";
import { UserError, say } from "@/i18n/message";
import { tileParts } from "./export/mesh";
import { buildFile } from "./export/job";
import { TILE, TILE_DEMO, TILE_LIMITS, TILE_VIEWS, type TileData, type TileDesign } from "./tile";
import { isTileStale, prepareTile, tileBudget, tileCode } from "./tileSolve";

const design = (urls: string[], more: Partial<TileDesign> = {}): TileDesign => ({ ...TILE_DEMO, content: urls.map((url) => ({ type: "url", fields: { url } })), ...more });
const five = ["https://example.com/上方", "https://example.com/n", "https://example.com/e", "https://example.com/s", "https://example.com/w"];
const error = (d: TileDesign) => {
  try {
    prepareTile(d);
  } catch (e) {
    return e instanceof UserError ? say(e.text) : String(e);
  }
  return "";
};

describe("tile settings", () => {
  it("the starting settings describe the ready-made demo", () => {
    const { spec, links } = prepareTile(TILE_DEMO), r = QQR.generate(spec);
    expect(links).toEqual(TILE.links);
    expect([r.n, r.params.border, r.dims, 5 / r.params.pitch]).toEqual([TILE.n, TILE.border, TILE.dims, TILE.vox]);
  });
  it("brings all five to the version the longest needs, or the chosen one", () => {
    expect(prepareTile(design(five)).spec.qr.map((m) => m.length)).toEqual(Array(5).fill(33 ** 2));
    expect(prepareTile(design(five, { version: 6, height: 9, border: 6 })).spec).toMatchObject({ height: 9, border: 6 });
    expect(prepareTile(design(five, { version: 6 })).spec.qr[0]).toHaveLength(41 ** 2);
  });
  it("says what is wrong with the contents", () => {
    expect(error(design(["", ...five.slice(1)]))).toContain("請先填好");
    expect(error(design(five, { version: 1 }))).toContain("至少版本 4");
    expect(error(design(["https://example.com/" + "a".repeat(300), ...five.slice(1)]))).toContain(`最高版本 ${TILE_LIMITS.version}`);
    expect(error(design(["https://example.com/" + "a".repeat(5000), ...five.slice(1)]))).toContain("太長");
  });
  it("is out of date only when the tile would change", () => {
    const made = design(five);
    expect(isTileStale(design(five), made)).toBe(false);
    expect(isTileStale(design(five, { version: 4 }), made)).toBe(false); // what automatic gives anyway
    for (const d of [design(five, { version: 5 }), design(five, { height: 9 }), design(five, { border: 5 }), design(five, { level: "Q" }), design([...five].reverse())]) expect(isTileStale(d, made)).toBe(true);
  });
  it("estimates the size from the longest content", () => {
    expect(tileBudget(TILE_DEMO, 5)).toMatchObject({ version: 3, sizeCm: 18.5, distanceCm: 30 });
    expect(tileBudget(design(["", "", "https://example.com/" + "a".repeat(300), "", ""]), 5)).toMatchObject({ version: null, longest: { view: "E" } });
    expect(tileBudget(design(["", "", "", "", ""]), 5)).toBeNull();
  });
});

describe("tile files", () => {
  beforeAll(async () => {
    const wasm = readFileSync(createRequire(import.meta.url).resolve("zxing-wasm/reader/zxing_reader.wasm"));
    await prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.length) as ArrayBuffer }, fireImmediately: true });
  });
  const read = async (tile: TileData, view: TileView) => {
    const { n, S } = tileCode(tile, view), px = 4, w = (n + 8) * px, image = { data: new Uint8ClampedArray(w * w * 4).fill(255), width: w, height: w, colorSpace: "srgb" };
    for (let y = 0; y < n * px; y++) for (let x = 0; x < n * px; x++) if (S[Math.floor(y / px) * n + Math.floor(x / px)]) image.data.fill(0, ((y + 4 * px) * w + x + 4 * px) * 4, ((y + 4 * px) * w + x + 4 * px) * 4 + 3);
    const [code] = await readBarcodes(image as ImageData, { formats: ["QRCode"] });
    return { text: code?.text, mirrored: code?.isMirrored };
  };
  it("each direction's flat code is read off the tile, never mirrored", async () => {
    const { spec, links } = prepareTile(design(five, { border: 6 })), r = QQR.generate(spec);
    const own: TileData = { vox: r.vox, dims: r.dims, white: r.white, black: r.black, n: r.n, border: 6, links };
    for (const tile of [TILE, own]) for (const v of TILE_VIEWS) expect(await read(tile, v), v).toEqual({ text: tile.links[v], mirrored: false });
    for (const v of TILE_VIEWS) expect(tileCode(own, v).S.every((x, i) => x === r.views[v].cellDark[QQR.cellOf(v, Math.floor(i / r.n), i % r.n, r.n)])).toBe(true);
  });
  it("a generated tile exports as closed solids, light and dark", async () => {
    const r = QQR.generate(prepareTile(design(["1", "2", "3", "4", "5"], { height: 9 })).spec);
    const parts = tileParts({ vox: r.vox, white: r.white, black: r.black }, 5, { dark: "#111111", light: "#eeeeee" });
    expect(parts.map((p) => [p.name, p.color])).toEqual([["light", "#eeeeee"], ["dark", "#111111"]]);
    for (const format of ["stl", "obj", "3mf"] as const) expect((await buildFile(format, parts)).closed, format).toBe(true);
  }, 20_000);
});
