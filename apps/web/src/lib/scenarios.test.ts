import { beforeEach, expect, it } from "vitest";
import { useStudio } from "@/store";
import { CONTENT_TYPES, encodeContent } from "./content";
import { SCENARIOS, SCENARIO_IDS, applyScenario } from "./scenarios";

const s = () => useStudio.getState();
beforeEach(() => useStudio.setState(useStudio.getInitialState()));

it("every slot is a content type the app has, with choices it offers", () => {
  for (const id of SCENARIO_IDS)
    for (const { type, preset = {} } of SCENARIOS[id].slots)
      for (const [k, v] of Object.entries(preset)) expect(CONTENT_TYPES[type].fields.find((f) => f.key === k)?.options?.map((o) => o[0])).toContain(v);
});
it("chooses the kinds, drops the example and leaves nothing to scan until it is filled in", () => {
  s().setDesign({ mode: "2qr_wall" });
  applyScenario("shop");
  expect(s().design.mode).toBe("3qr");
  expect(s().design.content.map((c) => c.type)).toEqual(["url", "wifi", "url"]);
  expect(s().design.content.map((c) => encodeContent(c.type, c.fields))).toEqual(["", "", ""]);
});
it("keeps what was typed for the same kind", () => {
  s().setContent(0, { type: "url", fields: { url: "https://mine.example" } });
  s().setContentType(1, "wifi");
  s().setContent(1, { type: "wifi", fields: { ssid: "Home" } });
  applyScenario("shop");
  expect(s().design.content[0].fields.url).toBe("https://mine.example");
  expect(s().design.content[1].fields.ssid).toBe("Home");
});
it("fills all five directions of the tile and only the tile", () => {
  s().setModel("tile");
  applyScenario("event");
  expect(s().tile.design.content.map((c) => c.type)).toEqual(["url", "event", "geo", "url", "social"]);
  expect(s().design).toBe(useStudio.getInitialState().design);
});
