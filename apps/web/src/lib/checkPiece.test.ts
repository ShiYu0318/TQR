import { beforeEach, describe, expect, it } from "vitest";
import { useStudio } from "@/store";
import { EMPTY, cameraError, logJson, record, targets, twins, type Read } from "./checkPiece";
import { TILE } from "./tile";

const design = () => useStudio.getState().design;
const read = (text: string, more: Partial<Read> = {}): Read => ({ text, mirrored: false, inverted: false, ...more });
beforeEach(() => useStudio.setState(useStudio.getInitialState()));

describe("what a piece should show", () => {
  it("follows the model and its mode", () => {
    expect(targets("sil", design()).map((x) => x.key)).toEqual(["top", "front", "side"]);
    expect(targets("sil", { ...design(), mode: "2qr_wall" }).map((x) => x.key)).toEqual(["top", "front"]);
    expect(targets("tile", design()).map((x) => x.text)).toEqual([TILE.links.T, TILE.links.N, TILE.links.E, TILE.links.S, TILE.links.W]);
  });
  it("is the short address when the links are changeable", () => {
    expect(targets("sil", { ...design(), redirect: { on: true, base: "https://u.github.io/q" } })[1].text).toBe("https://u.github.io/q/b");
  });
});

describe("recording reads", () => {
  it("ticks a direction off once however often the camera sees it", () => {
    const list = targets("sil", design()), one = record(EMPTY, list, [read("https://s.gd/bbb2")], "camera", 1234.5);
    expect(one.seen).toEqual({ front: "read" });
    expect(one.log).toMatchObject([{ directions: ["front"], source: "camera", ms: 1235 }]);
    expect(record(one, list, [read("https://s.gd/bbb2")], "camera", 50)).toBe(one);
    expect(record(one, list, [read("https://s.gd/bbb2")], "photo", 50).log).toHaveLength(2);
  });
  it("a mirror image waits for the read from the right side", () => {
    const list = targets("sil", design());
    let s = record(EMPTY, list, [read("https://s.gd/aaa1", { mirrored: true })], "camera", 1);
    expect(s.seen).toEqual({ top: "mirrored" });
    s = record(s, list, [read("https://s.gd/aaa1")], "camera", 1);
    expect(s.seen).toEqual({ top: "read" });
    expect(record(s, list, [read("https://s.gd/aaa1", { mirrored: true })], "camera", 1)).toBe(s);
  });
  it("a code of something else ticks nothing and is reported once", () => {
    const list = targets("sil", design()), s = record(EMPTY, list, [read("https://other.example")], "camera", 1);
    expect(s.seen).toEqual({});
    expect(s.log[0].directions).toEqual([]);
    expect(record(s, list, [read("https://other.example")], "camera", 1)).toBe(s);
  });
  it("directions with the same content are read together and named as such", () => {
    const d = design(), list = targets("sil", { ...d, content: [d.content[0], d.content[0], d.content[2]] });
    expect(twins(list).map((x) => x.key)).toEqual(["top", "front"]);
    expect(record(EMPTY, list, [read("https://s.gd/aaa1")], "photo", 1).log[0].directions).toEqual(["top", "front"]);
  });
  it("the log file holds no contents", () => {
    const list = targets("sil", design()), s = record(EMPTY, list, [read("https://s.gd/aaa1"), read("https://other.example")], "photo", 1);
    const text = logJson(s, list, { model: "sil", moduleMm: 3 });
    expect(JSON.parse(text).directions).toEqual({ top: "read", front: "not read", side: "not read" });
    expect(text).not.toMatch(/s\.gd|other\.example/);
  });
});

it("names each camera problem", () => {
  const said = ["NotAllowedError", "NotFoundError", "NotReadableError", "whatever"].map(cameraError);
  expect(new Set(said).size).toBe(4);
});
