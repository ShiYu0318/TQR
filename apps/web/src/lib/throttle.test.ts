import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { throttleLatest } from "./throttle";

describe("throttleLatest", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  it("passes on the latest value at most once per interval, and no repeats", () => {
    const said: string[] = [], out = throttleLatest<string>(2000, (x) => said.push(x));
    for (let i = 0; i < 30; i++) {
      out.push("frame " + i); // a new result every 150 ms while the model spins
      vi.advanceTimersByTime(150);
    }
    expect(said).toHaveLength(2);
    vi.advanceTimersByTime(5000);
    expect(said.at(-1)).toBe("frame 29");
    out.push("frame 29");
    vi.advanceTimersByTime(5000);
    expect(said).toHaveLength(3);
  });
  it("says nothing after stop", () => {
    const pass = vi.fn(), out = throttleLatest(100, pass);
    out.push("x");
    out.stop();
    vi.advanceTimersByTime(1000);
    expect(pass).not.toHaveBeenCalled();
  });
});
