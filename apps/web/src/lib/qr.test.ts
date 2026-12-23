// The share QR: level M when the link fits, L when only that fits, none when nothing does. Text of any script must come
// back from a real decoder unchanged.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import type { Level } from "@tqr/tri-core";
import { encodeContent } from "./content";
import { byteCapacity, byteLength, qrMatrix, qrSvg, qrVersion } from "./qr";

/** the matrix drawn at 4 px per module with a quiet zone, read back by zxing */
async function decode(text: string, level: Level): Promise<string | undefined> {
  const M = qrMatrix(text, qrVersion(text, level), level), n = Math.sqrt(M.length), k = 4, w = (n + 8) * k;
  const data = new Uint8ClampedArray(w * w * 4).fill(255);
  for (let y = 0; y < n * k; y++)
    for (let x = 0; x < n * k; x++)
      if (M[Math.floor(y / k) * n + Math.floor(x / k)]) data.fill(0, ((y + 4 * k) * w + x + 4 * k) * 4, ((y + 4 * k) * w + x + 4 * k) * 4 + 3);
  const found = await readBarcodes({ data, width: w, height: w, colorSpace: "srgb" } as ImageData, { formats: ["QRCode"] });
  return found[0]?.text;
}

describe("text outside Latin-1", () => {
  beforeAll(() => {
    const wasm = readFileSync(createRequire(import.meta.url).resolve("zxing-wasm/reader/zxing_reader.wasm"));
    prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer } });
  });
  it.each([
    ["a link", "https://s.gd/aaa1"],
    ["Chinese", "掃描看三個方向"],
    ["emoji", "TQR 🎲👩‍💻 ok"],
    ["a business card", encodeContent("vcard", { last: "王", first: "小明", org: "範例公司", city: "桃園市", note: "第一行\n第二行" })],
  ])("%s decodes to the same text", async (_, text) => {
    for (const level of ["L", "H"] as Level[]) expect(await decode(text, level)).toBe(text);
  });
  it("counts bytes, not characters, against the capacity", () => {
    for (const level of ["L", "M", "Q", "H"] as Level[])
      for (const v of [1, 2, 6, 9, 10, 26, 27, 40]) {
        const cap = byteCapacity(v, level), full = "字".repeat(Math.floor(cap / 3)) + "x".repeat(cap % 3);
        expect(byteLength(full)).toBe(cap);
        expect(qrVersion(full, level)).toBe(v);
        expect(qrMatrix(full, v, level)).toHaveLength((17 + 4 * v) ** 2); // the encoder agrees that it fits
        expect(() => qrMatrix(full + "x", v, level)).toThrow(); // and that one more byte does not
      }
  });
});

describe("share QR", () => {
  it("draws a link with a quiet zone at level M", () => {
    const link = "https://example.com/#s2." + "a".repeat(600);
    const qr = qrSvg(link)!;
    expect(qr.level).toBe("M");
    expect(qr.version).toBe(qrVersion(link, "M"));
    const size = 17 + 4 * qr.version + 4;
    expect(qr.svg).toContain(`viewBox="0 0 ${size} ${size}"`);
    expect(qr.svg).toContain('fill="#fff"');
  });
  it("falls back to level L, then gives up", () => {
    const mOnlyTooLong = "x".repeat(2400); // over version 40 at M (2331 bytes), within L (2953)
    expect(qrSvg(mOnlyTooLong)?.level).toBe("L");
    expect(qrSvg("x".repeat(3100))).toBeNull();
  });
});
