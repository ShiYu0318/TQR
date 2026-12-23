import { beforeEach, expect, it } from "vitest";
import { useStudio } from "./store";
import { getState, setState } from "./lib/share";

const s = () => useStudio.getState();
beforeEach(() => useStudio.setState(useStudio.getInitialState()));

it("switching the content type and back keeps what was typed, per view", () => {
  s().setContent(0, { type: "url", fields: { url: "https://a.b" } });
  s().setContentType(0, "wifi");
  expect(s().design.content[0]).toEqual({ type: "wifi", fields: {} });
  s().setContent(0, { type: "wifi", fields: { ssid: "x" } });
  s().setContentType(1, "wifi");
  expect(s().design.content[1].fields).toEqual({}); // another view has its own
  s().setContentType(0, "url");
  expect(s().design.content[0].fields).toEqual({ url: "https://a.b" });
  s().setContentType(0, "wifi");
  expect(s().design.content[0].fields).toEqual({ ssid: "x" });
});

it("opening another design forgets it", () => {
  s().setContentType(0, "tel");
  setState(getState());
  s().setContentType(0, "url");
  expect(s().design.content[0].fields).toEqual({});
});
