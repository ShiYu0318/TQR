// src/js/tri_core.js and qqr_core.js are classic scripts (each defines one global `var`, and sets module.exports under
// Node) so that scripts such as tests/jstest.js can load them as is. For ES-module builds this plugin appends the
// default export when a file is loaded: no copy of the code, and no eval at run time. A local `module` is declared
// first so the file's own `module.exports = ...` stays inert even where a runner provides a `module` object.
import { fileURLToPath } from "node:url";

// Vite ids always use forward slashes; Windows paths do not
const slashes = (path) => path.replace(/\\/g, "/");
const path = (name) => slashes(fileURLToPath(new URL("../../src/js/" + name, import.meta.url)));
const CORES = new Map([[path("tri_core.js"), "TRI"], [path("qqr_core.js"), "QQR"]]);

/** @returns {import("vite").Plugin} */
export function triCore() {
  return {
    name: "tqr-tri-core",
    enforce: "pre",
    transform(code, id) {
      const name = CORES.get(slashes(id.split("?")[0]));
      if (!name) return null;
      return { code: `var module = undefined;\n${code}\nexport default ${name};\n`, map: null };
    },
  };
}
