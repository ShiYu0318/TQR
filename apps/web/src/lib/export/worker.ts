import * as Comlink from "comlink";
import type { MeshApi } from "@/workers/mesh.worker";
import { spawnMesher } from "@/lib/spawn";
import { LibraryError } from "./errors";
import type { MeshFile, MeshFormat } from "./job";
import type { Part } from "./mesh";

/** build the file in a worker of its own, stopped afterwards so that its memory is given back */
export async function buildInWorker(format: MeshFormat, parts: Part[]): Promise<MeshFile> {
  const worker = spawnMesher();
  try {
    return await new Promise<MeshFile>((resolve, reject) => {
      // a script that could not be fetched reports an event without a message
      worker.onerror = (e) => reject(e.message ? new Error(e.message) : new LibraryError("worker not loaded"));
      Comlink.wrap<MeshApi>(worker).buildFile(format, parts).then(resolve, reject);
    });
  } finally {
    worker.terminate();
  }
}
