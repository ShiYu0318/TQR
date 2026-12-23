import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStudio } from "@/store";
import { GROUP_MS, keepHistory, redo, undo, useHistory } from "./history";

const s = () => useStudio.getState();
let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  useStudio.setState(useStudio.getInitialState());
  stop = keepHistory();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});
const later = () => vi.advanceTimersByTime(GROUP_MS + 1);

describe("undo and redo", () => {
  it("walk through the steps and back", () => {
    s().setDesign({ budget: 40 }); later();
    s().setModuleMm("sil", 5); later();
    s().setTileDesign({ border: 6 }); later();
    undo(); expect(s().tile.design.border).toBe(4);
    undo(); expect(s().moduleMm.sil).toBe(3);
    undo(); expect(s().design.budget).toBe(50);
    undo(); expect(s().design.budget).toBe(50);
    redo(); redo(); redo();
    expect([s().design.budget, s().moduleMm.sil, s().tile.design.border]).toEqual([40, 5, 6]);
  });
  it("take quick changes together and forget the redo after a new change", () => {
    for (const budget of [41, 42, 43]) s().setDesign({ budget });
    expect(useHistory.getState().past).toHaveLength(1);
    undo(); expect(s().design.budget).toBe(50);
    s().setDesign({ strut: 25 });
    expect(useHistory.getState().future).toEqual([]);
  });
  it("leave the camera and the model alone, and end at another saved design", () => {
    s().setCamera({ distanceCm: 99 });
    expect(useHistory.getState().past).toEqual([]);
    s().setDesign({ budget: 40 }); later();
    useStudio.setState({ openDesign: "b", design: { ...s().design, budget: 10 } });
    undo(); expect(s().design.budget).toBe(10);
  });
});
