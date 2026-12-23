import { describe, expect, it } from "vitest";
import { slantZoom, type Box } from "./slantZoom";

const box: Box = [[-60, -90, -60], [60, 60, 60]], r = Math.SQRT1_2;

describe("slantZoom", () => {
  it("leaves straight views alone, even when the boxes do not fit", () => {
    expect(slantZoom([box], [0, 1, 0], [0, 0, 1], 50)).toBe(1);
    expect(slantZoom([box], [0, 0, -1], [0, 1, 0], 50)).toBe(1);
    expect(slantZoom([box], [0, Math.cos(0.05), 0], [0, Math.sin(0.05), Math.cos(0.05)], 50)).toBe(1); // about 3° off
  });
  it("makes room for the furthest corner in a slanted view", () => {
    expect(slantZoom([box], [0, r, -r], [0, r, r], 100)).toBeCloseTo((150 * r) / 100, 6);
  });
  it("never zooms in", () => {
    expect(slantZoom([box], [0, r, -r], [0, r, r], 500)).toBe(1);
    expect(slantZoom([], [0, r, -r], [0, r, r], 500)).toBe(1);
  });
});
