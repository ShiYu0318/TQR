import { beforeEach, describe, expect, it } from "vitest";
import { useStudio } from "@/store";
import { ISO_ELEVATION } from "@/three/live";
import { placeholder } from "./solve";
import { showResult } from "./actions";

const shown = (look: "sil" | "real" | "solid" | "pieces", iso: boolean) => {
  useStudio.getState().setLook({ look });
  showResult(placeholder(), [], undefined, iso);
  const { azimuth, elevation } = useStudio.getState().viewRequest;
  return [azimuth, elevation];
};

describe("the view after generating", () => {
  beforeEach(() => useStudio.setState(useStudio.getInitialState()));
  it("is the front in the silhouette look, where the isometric view is a black shape", () => {
    expect(shown("sil", true)).toEqual([0, 0]);
  });
  it("is isometric in the other looks", () => {
    for (const look of ["real", "solid", "pieces"] as const) expect(shown(look, true)).toEqual([45, ISO_ELEVATION]);
    expect(shown("real", false)).toEqual([0, 0]);
  });
});
