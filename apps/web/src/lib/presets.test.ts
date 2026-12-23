// Every preset, applied to the example design: it prints, in one piece, and every view of the finished mesh still reads.
import { beforeAll, describe, expect, it } from "vitest";
import { useStudio } from "@/store";
import { solve } from "./solve";
import { standFor } from "./extras";
import { buildMesh, sculptureParts } from "./export/mesh";
import { fuse } from "./export/parts";
import { standPart, standSize } from "./export/stand";
import { loadDecoder, read, silhouetteOf } from "./export/project.testkit";
import { PRESETS, PRESET_IDS, applyPreset, isActive } from "./presets";
import { PROCESSES, printChecks, sculptureShape } from "./print";

describe("presets", () => {
  beforeAll(loadDecoder);
  it.each(PRESET_IDS)("%s", async (id) => {
    const p = PRESETS[id], start = useStudio.getInitialState(), design = { ...start.design, ...p.design }, print = { ...start.print, ...p.print };
    const { result, links } = solve(design), side = result.n * p.moduleMm;
    expect(result.evals.every((e) => e.ok)).toBe(true);
    const stand = standFor(result, design.strut / 100, p.moduleMm, print);
    expect(!!stand).toBe(p.print.stand);
    const checks = printChecks(sculptureShape(result, design.strut / 100), PROCESSES[print.process], p.moduleMm, stand ? standSize(stand, side) : [side, side, side]);
    expect(checks.filter((c) => !c.ok && c.id !== "edges")).toEqual([]);
    const whole = fuse([...sculptureParts(result, design.strut / 100, p.moduleMm, new Set(), start.look.colors), ...(stand ? [standPart(stand)] : [])]);
    const mesh = await buildMesh(whole.boxes, whole.scale);
    expect(mesh).toMatchObject({ closed: true, pieces: 1 });
    for (let view = 0; view < 3; view++) expect(await read(silhouetteOf(mesh, view, side, p.moduleMm, 5)), `view ${view}`).toBe(links[view]);
  }, 60_000);

  it("set everything at once and keep the content; a sculpture that still fits is not solved again", () => {
    const start = useStudio.getInitialState(), { result, links } = solve({ ...start.design, method: "strut" });
    // pretend it was made with the desk settings: the test piece has the same structure at another size
    useStudio.setState({ ...start, result, links, design: { ...start.design, ...PRESETS.desk.design }, generatedWith: { ...start.design, ...PRESETS.desk.design } });
    applyPreset("sample");
    const s = useStudio.getState();
    expect(PRESET_IDS.filter((id) => isActive(id, s))).toEqual(["sample"]);
    expect(s.busy).toBe(false);
    expect(s.result).toBe(result);
    expect(s.design.content).toBe(start.design.content);
  });
});
