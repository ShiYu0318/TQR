import { expect, it } from "vitest";
import { estimateSeconds } from "./estimate";

it("follows the measured times and grows with the version", () => {
  expect(estimateSeconds(3, "bridge")).toBeCloseTo(1);
  expect(estimateSeconds(11, "bridge+strut")).toBeCloseTo(20);
  expect(estimateSeconds(20, "bridge")).toBeCloseTo(240);
  expect(estimateSeconds(20, "strut")).toBeCloseTo(24);
  for (let v = 2; v <= 40; v++) expect(estimateSeconds(v, "bridge")).toBeGreaterThan(estimateSeconds(v - 1, "bridge"));
});
