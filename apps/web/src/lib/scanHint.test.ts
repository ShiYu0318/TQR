import { describe, expect, it } from "vitest";
import { ISO_ELEVATION, cmToSlider, sliderToCm } from "@/three/live";
import { farDistanceCm, maxDistanceCm, readDistanceCm } from "@/three/geometry";
import { scanHint, type ViewState } from "./scanHint";

const v3: ViewState = { model: "sil", azimuth: 0, elevation: 0, distanceCm: 600, needCm: readDistanceCm(29, 3), mode: "3qr", ok: [true, true, true] };

describe("scanHint", () => {
  it("only says where to turn when the view is no reading direction", () => {
    expect(scanHint({ ...v3, azimuth: 45, elevation: ISO_ELEVATION })).toEqual({ turn: true, reason: "轉到上、前、側面即可讀碼" });
    expect(scanHint({ ...v3, azimuth: 45, mode: "2qr_wall" })).toEqual({ turn: true, reason: "轉到上面或前面即可讀碼" });
    expect(scanHint({ ...v3, model: "tile", elevation: 10 }).turn).toBe(true);
    for (const [azimuth, elevation, turn] of [[180, 40], [355, 36], [90, 54], [45, 80], [45, 45, true], [0, 65, true], [0, 30, true]] as [number, number, true?][])
      expect(scanHint({ ...v3, model: "tile", azimuth, elevation }).turn, `${azimuth} ${elevation}`).toBe(turn);
  });
  it("names the wall or logo from both sides of its axis", () => {
    for (const azimuth of [90, 270]) {
      expect(scanHint({ ...v3, azimuth, mode: "2qr_wall" }).reason).toBe("這一面是牆，不是 QR");
      expect(scanHint({ ...v3, azimuth, mode: "2qr_logo" }).reason).toBe("這一面是 Logo，不是 QR");
    }
  });
  it("gives the distance a large sculpture needs", () => {
    const needCm = readDistanceCm(57, 3);
    expect(scanHint({ ...v3, needCm, distanceCm: 1000 })).toEqual({ reason: "剪影要從約 {m} m 外看才讀得到", vars: { m: needCm / 100 } });
    expect(scanHint({ ...v3, needCm, distanceCm: needCm }).vars).toBeUndefined();
  });
  it("points to the checks when the view failed them", () => {
    expect(scanHint({ ...v3, elevation: -90, ok: [false, true, true] }).reason).toMatch("沒有通過檢查");
    expect(scanHint({ ...v3, ok: [false, true, true] }).reason).not.toMatch("沒有通過檢查");
  });
});

describe("camera distance", () => {
  it("reaches what every version needs, at any module size", () => {
    for (const n of [21, 41, 57]) for (const mm of [1, 3, 20]) {
      const max = maxDistanceCm(n, mm);
      expect(farDistanceCm(n, mm)).toBeGreaterThanOrEqual(readDistanceCm(n, mm));
      expect(max).toBeGreaterThanOrEqual(farDistanceCm(n, mm));
      expect(sliderToCm(1000, max)).toBe(max);
      expect(sliderToCm(cmToSlider(600, max), max) / 600).toBeCloseTo(1, 1);
    }
    expect(maxDistanceCm(29, 3)).toBe(1000);
  });
});
