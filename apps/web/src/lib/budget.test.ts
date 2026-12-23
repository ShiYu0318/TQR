import { beforeEach, describe, expect, it } from "vitest";
import { say } from "@/i18n/message";
import { useStudio } from "@/store";
import { contentBudget, timeText } from "./budget";
import { prepare } from "./solve";

const url = (u: string) => ({ type: "url", fields: { url: u } });
const budget = () => contentBudget(useStudio.getState().design, 3);
beforeEach(() => useStudio.setState(useStudio.getInitialState()));

describe("content budget", () => {
  it("agrees with the solver's own version and gives the size of the default design", () => {
    const b = budget()!;
    expect(b.version).toBe(prepare(useStudio.getState().design).spec.version);
    expect(b).toMatchObject({ needed: 3, sizeCm: 8.7, target: null });
  });
  it("names the longest view and what it has to shrink to", () => {
    useStudio.getState().setContent(1, url("https://example.com/" + "a".repeat(120)));
    const b = budget()!;
    expect(b.needed).toBeGreaterThan(6);
    expect(b.longest).toEqual({ view: 1, bytes: 140 });
    useStudio.getState().setContent(1, url("https://example.com/" + "a".repeat(b.target! - 20)));
    expect(budget()).toMatchObject({ needed: 6, target: null });
  });
  it("counts bytes and ignores a view the mode does not use", () => {
    useStudio.getState().setContent(0, { type: "text", fields: { text: "掃描看三個方向" } });
    useStudio.getState().setContent(2, url("https://example.com/" + "a".repeat(200)));
    useStudio.getState().setDesign({ mode: "2qr_wall" });
    expect(budget()!.longest).toEqual({ view: 0, bytes: 21 });
  });
  it("handles empty and impossible content", () => {
    for (const i of [0, 1, 2]) useStudio.getState().setContent(i, url(""));
    expect(budget()).toBeNull();
    useStudio.getState().setContent(2, { type: "text", fields: { text: "x".repeat(3000) } });
    expect(budget()).toMatchObject({ needed: null, longest: { view: 2 } });
  });
  it("puts times in words", () => {
    expect([0.2, 2.2, 21, 65, 240, 5000].map((s) => say(timeText(s)))).toEqual(["約 1 秒", "約 2 秒", "約 20 秒", "約 1 分鐘", "約 4 分鐘", "超過半小時"]);
  });
});
