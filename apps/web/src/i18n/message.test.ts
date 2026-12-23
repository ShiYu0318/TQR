import { afterEach, describe, expect, it } from "vitest";
import { setLanguage } from ".";
import { msg, say } from "./message";

describe("messages", () => {
  afterEach(() => setLanguage("zh"));
  it("follow a language switch, with nested messages translated too", () => {
    const m = msg("Logo 太大：{view}的第 {b} 區塊要改動 {x} 個碼字，但只能更正 {c} 個。請縮小 Logo、改用「字外框」或「透明底」，或加大 QR 版本。", { view: msg("前方"), b: 1, x: 9, c: 4 });
    expect(say(m)).toContain("前方的第 1 區塊");
    setLanguage("en");
    expect(say(m)).toContain("block 1 of the Front view would change 9");
    expect(say([msg("已匯入 {a} 個設計", { a: 2 }), msg("。")])).toBe("Imported 2 designs.");
    expect(say(null)).toBe("");
  });
});
