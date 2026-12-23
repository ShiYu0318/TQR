import { describe, expect, it } from "vitest";
import { DEFAULT_CLIP, HOLD_S, RATIOS, TITLE_MAX, clipSize, readClip } from "./clipSettings";
import { silhouetteShare } from "./clip";

it("frames have even sides, as video codecs need, and the short side asked for", () => {
  for (const r of RATIOS)
    for (const f of ["video", "gif", "set"] as const) {
      const [w, h] = clipSize(f, r);
      expect([w % 2, h % 2]).toEqual([0, 0]);
      expect(Math.min(w, h)).toBe(f === "gif" ? 540 : 1080);
    }
  expect(clipSize("video", "9:16")).toEqual([1080, 1920]);
});

describe("remembered settings", () => {
  it("survive a round trip and are repaired when damaged", () => {
    const mine = { ...DEFAULT_CLIP, format: "gif" as const, ratio: "9:16" as const, hold: 4, title: "Hi", logo: false };
    expect(readClip(JSON.parse(JSON.stringify(mine)))).toEqual(mine);
    expect(readClip(undefined)).toEqual(DEFAULT_CLIP);
    expect(readClip({ format: "exe", ratio: "7:3", hold: 1e9, turn: "x", title: "a".repeat(99), captions: 1 })).toEqual({ ...DEFAULT_CLIP, hold: HOLD_S[1], title: "a".repeat(TITLE_MAX) });
  });
});

it("the silhouette is complete for the whole pause and gone half way round", () => {
  expect([silhouetteShare(1), silhouetteShare(0)]).toEqual([1, 0]);
});
