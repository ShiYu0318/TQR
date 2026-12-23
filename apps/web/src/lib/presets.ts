// One click for a use: size, structure and process that go together. A preset is only here if the example design passes
// every print check at its size and still reads from all three sides with its struts and stand (presets.test.ts).
// There is no keyring: small enough for one, the struts are too thin to print, and it would still need a light behind
// it and a zoom lens from metres away.
import { useStudio, type Design } from "@/store";
import { generate, showResult } from "./actions";
import type { PrintSettings } from "./print";
import { isStale } from "./stale";

export type PresetId = "desk" | "lightbox" | "sample";

export interface Preset {
  name: string;
  about: string;
  moduleMm: number;
  design: Pick<Design, "method" | "strut" | "budget">;
  print: Pick<PrintSettings, "process" | "stand" | "slot">;
}

export const PRESETS: Record<PresetId, Preset> = {
  desk: {
    name: "桌上擺飾",
    about: "小一點、支架佔比大一點，附底座。要用 0.2 mm 噴嘴，較粗的噴嘴印不出這麼細的支架。",
    moduleMm: 2,
    design: { method: "bridge+strut", strut: 25, budget: 50 },
    print: { process: "fdm02", stand: true, slot: false },
  },
  lightbox: {
    name: "展場燈箱",
    about: "大一點、支架佔比小一點，多留糾錯能力給相機。附底座和背光板溝槽，用常見的 0.4 mm 噴嘴。",
    moduleMm: 4,
    design: { method: "bridge+strut", strut: 20, budget: 30 },
    print: { process: "fdm04", stand: true, slot: true },
  },
  sample: {
    name: "小型試片",
    about: "正式列印前先試機器和材料：0.2 mm 噴嘴還印得出來的小尺寸，不附底座。",
    moduleMm: 1.6,
    design: { method: "bridge+strut", strut: 25, budget: 50 },
    print: { process: "fdm02", stand: false, slot: false },
  },
};
export const PRESET_IDS = Object.keys(PRESETS) as PresetId[];

type Settings = Pick<ReturnType<typeof useStudio.getState>, "design" | "moduleMm" | "print">;

/** the settings on screen are exactly this preset's */
export function isActive(id: PresetId, s: Settings): boolean {
  const p = PRESETS[id], same = <T extends object>(want: Partial<T>, have: T) => (Object.keys(want) as (keyof T)[]).every((k) => want[k] === have[k]);
  return s.moduleMm.sil === p.moduleMm && same<Design>(p.design, s.design) && same<PrintSettings>(p.print, s.print);
}

/** set everything at once, and generate again only when the structure really changes */
export function applyPreset(id: PresetId) {
  const { moduleMm, design, print } = PRESETS[id], s = useStudio.getState();
  s.setDesign(design);
  s.setModuleMm("sil", moduleMm);
  s.setPrint(print);
  const { result, links, generatedWith, design: now } = useStudio.getState();
  if (!result || !generatedWith || isStale(now, generatedWith)) void generate({ iso: true });
  else showResult(result, links, now, true); // same sculpture, framed from the distance its new size needs
}
