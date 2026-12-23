// The plugin must find the solver file whichever way the platform writes its path.
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { triCore } from "../vite.js";

const core = fileURLToPath(new URL("../../../src/js/tri_core.js", import.meta.url));

it("adds the export to the solver only, with either kind of slash", () => {
  const { transform } = triCore();
  for (const id of [core, core + "?worker", core.replace(/\//g, "\\")]) expect(transform("var TRI;", id)?.code).toContain("export default TRI;");
  expect(transform("var TRI;", core.replace("tri_core", "other"))).toBeNull();
});
