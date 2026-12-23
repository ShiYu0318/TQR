import { expect, it } from "vitest";
import { estimateSeconds } from "./estimate";

it("follows the measured times and grows with the version", () => {
  expect(estimateSeconds(3, "bridge")).toBeCloseTo(0.3);
  expect(estimateSeconds(11, "bridge+strut")).toBeCloseTo(4);
  expect(estimateSeconds(20, "bridge")).toBeCloseTo(38);
  expect(estimateSeconds(20, "strut")).toBeCloseTo(3.8);
  expect(estimateSeconds(20, "free")).toBeCloseTo(19);
  for (let v = 2; v <= 40; v++) expect(estimateSeconds(v, "bridge")).toBeGreaterThan(estimateSeconds(v - 1, "bridge"));
});
