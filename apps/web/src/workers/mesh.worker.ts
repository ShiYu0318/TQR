// Builds the printable files off the main thread. manifold's .wasm is bundled and served by the site itself.
import * as Comlink from "comlink";
import wasmUrl from "manifold-3d/manifold.wasm?url";
import { buildFile } from "@/lib/export/job";
import { setManifoldWasm } from "@/lib/export/mesh";

setManifoldWasm(wasmUrl);

const api = { buildFile };

export type MeshApi = typeof api;
Comlink.expose(api);
