import { describe, expect, it } from "vitest";
import { useStudio, type Design } from "@/store";
import { isStale } from "./stale";

const base = useStudio.getInitialState().design;
const url = (u: string) => ({ type: "url", fields: { url: u } });
const logo = (patch: Partial<Design["centerLogo"]>) => ({ ...base.centerLogo, ...patch });

describe("isStale", () => {
  it("is false without a model and for the same settings", () => {
    expect(isStale(base, null)).toBe(false);
    expect(isStale(base, base)).toBe(false);
    expect(isStale(structuredClone(base), base)).toBe(false);
  });
  it("sees every setting that reaches the solver", () => {
    const changes: Partial<Design>[] = [
      { content: [url("https://s.gd/new"), base.content[1], base.content[2]] },
      { mode: "2qr_wall" }, { level: "M" }, { version: 5 }, { method: "strut" }, { relaxed: true }, { budget: 80 },
      { centerLogo: logo({ kind: "text" }) },
    ];
    for (const c of changes) expect(isStale({ ...base, ...c }, base), JSON.stringify(c)).toBe(true);
    const side: Design = { ...base, mode: "2qr_logo" };
    expect(isStale({ ...side, sideLogo: { ...side.sideLogo, kind: "star" } }, side)).toBe(true);
    const centre: Design = { ...base, centerLogo: logo({ kind: "text" }) };
    expect(isStale({ ...centre, centerLogo: { ...centre.centerLogo, size: 11 } }, centre)).toBe(true);
    expect(isStale({ ...centre, centerLogo: { ...centre.centerLogo, views: [0] } }, centre)).toBe(true);
  });
  it("ignores what cannot change the sculpture", () => {
    expect(isStale({ ...base, strut: 30 }, base)).toBe(false); // drawn live
    expect(isStale({ ...base, version: 3 }, base)).toBe(false); // what auto picks anyway
    expect(isStale({ ...base, content: [url("s.gd/aaa1"), base.content[1], base.content[2]] }, base)).toBe(false); // same text
    expect(isStale({ ...base, sideLogo: { ...base.sideLogo, kind: "star" } }, base)).toBe(false); // no side picture
    expect(isStale({ ...base, centerLogo: logo({ size: 15 }) }, base)).toBe(false); // no centre logo
    const wall: Design = { ...base, mode: "2qr_wall" }, strut: Design = { ...base, method: "strut" };
    expect(isStale({ ...wall, content: [base.content[0], base.content[1], url("https://x.y")] }, wall)).toBe(false);
    expect(isStale({ ...strut, relaxed: true, budget: 90 }, strut)).toBe(false);
  });
});
