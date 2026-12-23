import * as Comlink from "comlink";
import type { MeshApi } from "@/workers/mesh.worker";
import { spawnMesher } from "@/lib/spawn";
import type { MeshFile, MeshFormat } from "./job";
import type { Part } from "./mesh";

/** build the file in a worker of its own, stopped afterwards so that its memory is given back */
export async function buildInWorker(format: MeshFormat, parts: Part[]): Promise<MeshFile> {
  const worker = spawnMesher();
  try {
    return await new Promise<MeshFile>((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(e.message || "worker failed to load"));
      Comlink.wrap<MeshApi>(worker).buildFile(format, parts).then(resolve, reject);
    });
  } finally {
    worker.terminate();
  }
}
