import { describe, expect, it } from "vitest";
import TRI from "@tqr/tri-core";
import { qrMatrix } from "./qr";
import { TILE } from "./tile";
import { PROCESSES, PROCESS_IDS, edgeContacts, fits, printChecks, sculptureShape, smallestModule, tileShape } from "./print";
import { sculptureParts } from "./export/mesh";

const grid = (n: number, cells: number[][]) => {
  const V = new Uint8Array(n ** 3);
  for (const [x, y, z] of cells) V[(x * n + y) * n + z] = 1;
  return { V, n };
};
const failed = (...a: Parameters<typeof printChecks>) => printChecks(...a).filter((c) => !c.ok).map((c) => c.id);

describe("cubes joined only along an edge", () => {
  it("counts them in every plane and direction, but not faces, corners or filled edges", () => {
    expect(edgeContacts(grid(3, [[0, 0, 0], [1, 1, 0]]))).toBe(1);
    expect(edgeContacts(grid(3, [[0, 1, 0], [1, 0, 0]]))).toBe(1);
    expect(edgeContacts(grid(3, [[2, 0, 2], [2, 1, 1]]))).toBe(1);
    expect(edgeContacts(grid(3, [[0, 2, 2], [1, 2, 1]]))).toBe(1);
    expect(edgeContacts(grid(3, [[0, 0, 0], [1, 0, 0]]))).toBe(0);
    expect(edgeContacts(grid(3, [[0, 0, 0], [1, 1, 1]]))).toBe(0);
    expect(edgeContacts(grid(3, [[0, 0, 0], [1, 1, 0], [1, 0, 0]]))).toBe(0);
    // the last cell of a row is no neighbour of the first of the next one
    expect(edgeContacts(grid(3, [[0, 0, 2], [1, 1, 0]]))).toBe(0);
  });
});

describe("printability", () => {
  const qr = ["a", "b", "c"].map((x) => qrMatrix("https://s.gd/" + x, 3, "H"));
  const r = TRI.generate({ qr, version: 3, level: "H", mode: "3qr", method: "strut" });
  it("measures the strut that is really exported", () => {
    for (const w of [0.1, 0.15, 0.2, 0.25, 0.3]) {
      const [body] = sculptureParts(r, w, 3, new Set(), { model: "#000000", finder: "#000000" });
      expect(sculptureShape(r, w).thin * 3).toBeCloseTo(body.scale, 9);
    }
  });
  it.each(PROCESS_IDS)("%s: the smallest module passes and a tenth less does not", (id) => {
    const p = PROCESSES[id];
    for (const shape of [sculptureShape(r, 0.2), sculptureShape(r, 0.3), tileShape(TILE.vox)]) {
      const s = smallestModule(shape, p)!, details = (m: number) => failed(shape, p, m, [1, 1, 1]).filter((x) => !["edges", "colour", "shade"].includes(x));
      expect(details(s)).toEqual([]);
      if (s > 1) expect(details(s - 0.1)).not.toEqual([]);
    }
  });
  it("the 3 mm default is too fine for a 0.4 mm nozzle; the fix is 4 mm", () => {
    const shape = sculptureShape(r, 0.2);
    expect(failed(shape, PROCESSES.fdm04, 3, [87, 87, 87])).toContain("strut");
    expect(smallestModule(shape, PROCESSES.fdm04)).toBe(4);
  });
  it("says when struts are too wide to scan through", () => {
    expect(failed(sculptureShape(r, 0.25), PROCESSES.fdm04, 6, [174, 174, 174])).not.toContain("shade");
    expect(failed(sculptureShape(r, 0.3), PROCESSES.fdm04, 6, [174, 174, 174])).toContain("shade");
  });
  it("without struts only cubes and gaps count", () => {
    const shape = sculptureShape({ ...r, E: [] }, 0.1);
    expect(shape.thin).toBe(0);
    expect(smallestModule(shape, PROCESSES.fdm04)).toBe(1);
  });
  it("the tile needs two colours, and a skin as wide as one line", () => {
    const shape = tileShape(TILE.vox);
    expect(failed(shape, PROCESSES.fdm04, 5, [185, 185, 6])).toEqual([]);
    expect(failed(shape, PROCESSES.fdm04, 4.7, [174, 174, 6])).toEqual(["skin"]);
    expect(failed(shape, PROCESSES.sla, 5, [100, 100, 6])).toEqual(["colour"]);
  });
  it("a clear casing needs a thick enough wall and always a second material", () => {
    const shape = sculptureShape({ ...r, E: [] }, 0.2), size = [93, 93, 93];
    expect(failed(shape, PROCESSES.sla, 3, size, 3).filter((x) => x !== "edges")).toEqual(["clear"]);
    expect(failed(shape, PROCESSES.powder, 3, size, 0.5).filter((x) => x !== "edges")).toEqual(["casing", "clear"]);
  });
  it("a part may lie on any face to fit", () => {
    expect(fits([240, 100, 100], [220, 220, 250])).toBe(true);
    expect(fits([240, 230, 10], [220, 220, 250])).toBe(false);
  });
});
