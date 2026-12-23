import { describe, expect, it } from "vitest";
import { fileBase } from "./fileName";

describe("file names", () => {
  it.each([
    ["tqr", "tqr"],
    ["", "tqr"],
    [" . . ", "tqr"],
    ["我的設計 第2版", "我的設計 第2版"],
    ["a/b\\c:d*e?f\"g<h>i|j", "a-b-c-d-e-f-g-h-i-j"],
    ["a\u0000b\n\tc\u007f\u0085", "abc"],
    ["tqr\u202egnp", "tqrgnp"],
    ["design. . .", "design"],
    [" v1.2 ", "v1.2"],
    [".hidden", ".hidden"],
    ["CON", "_CON"],
    ["con. ", "_con"],
    ["nul.v2", "_nul.v2"],
    ["Lpt1", "_Lpt1"],
    ["com¹", "_com¹"],
    ["console", "console"],
    ["COM10", "COM10"],
  ])("%j becomes %j", (name, base) => expect(fileBase(name)).toBe(base));
  it("long names leave room for the extension and never split a character", () => {
    const base = fileBase("設計🧊".repeat(60));
    expect(new TextEncoder().encode(base).length).toBeLessThanOrEqual(200);
    expect(base).not.toMatch(/\p{Cs}/u);
    expect(base.startsWith("設計🧊設計")).toBe(true);
  });
});
