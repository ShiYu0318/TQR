import { describe, expect, it } from "vitest";
import { sculptureStops, tileStops, tourAt, tourFrames, tourSeconds } from "./tour";
import { TILE } from "./tile";

const links = ["https://a", "https://b", "https://c"], pace = { hold: 2, turn: 1.5 };
const three = sculptureStops({ kinds: ["qr", "qr", "qr"] }, links);

describe("stops", () => {
  it("are the readable directions with their own link", () => {
    expect(three.map((s) => [s.id, s.link])).toEqual([["front", "https://b"], ["side", "https://c"], ["top", "https://a"]]);
    expect(sculptureStops({ kinds: ["qr", "qr", "wall"] }, links).map((s) => s.id)).toEqual(["front", "top"]);
    expect(sculptureStops(null, links)).toEqual([]);
    expect(tileStops(TILE).map((s) => s.link).sort()).toEqual(Object.values(TILE.links).sort());
  });
});

describe("the path", () => {
  it("rests exactly on every code for the whole pause", () => {
    three.forEach((s, i) => {
      for (const dt of [0, 1, 1.99]) expect(tourAt(three, pace, i * 3.5 + dt)).toMatchObject({ azimuth: s.azimuth, elevation: s.elevation, stop: i, still: true, near: 1 });
    });
  });
  it("closes the loop and never jumps, also round north", () => {
    for (const stops of [three, tileStops(TILE)]) {
      const total = tourSeconds(stops.length, pace);
      expect(tourAt(stops, pace, total)).toEqual(tourAt(stops, pace, 0));
      for (let t = 0; t < total; t += 0.01) {
        const a = tourAt(stops, pace, t), b = tourAt(stops, pace, t + 0.01), d = Math.abs(a.azimuth - b.azimuth);
        expect(Math.min(d, 360 - d) + Math.abs(a.elevation - b.elevation)).toBeLessThan(6);
      }
    }
  });
  it("one code alone stays in front", () => {
    const one = three.slice(0, 1);
    expect(tourSeconds(1, pace)).toBe(2);
    expect(tourAt(one, pace, 5)).toMatchObject({ stop: 0, still: true });
    expect(tourFrames(one, pace, 30)).toHaveLength(1);
  });
});

it("frames follow each other without gaps and hold each code once", () => {
  const f = tourFrames(three, pace, 30);
  expect(f.filter((x) => x.pose.still).map((x) => x.seconds)).toEqual([2, 2, 2]);
  f.forEach((x, i) => expect(x.at + x.seconds).toBeCloseTo(f[i + 1]?.at ?? tourSeconds(3, pace)));
});
