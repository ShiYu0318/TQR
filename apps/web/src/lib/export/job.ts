// One mesh export from start to finish: only the solids the format needs, then the file. Runs in the mesh worker.
import { objText, stlBinary, threeMF } from "./formats";
import { buildMesh, type Part } from "./mesh";
import { fuse } from "./parts";

export type MeshFormat = "stl" | "obj" | "3mf";

export interface MeshFile {
  blob: Blob;
  triangles: number;
  /** separate solids: of the whole model, or of each part for 3MF */
  pieces: number[];
  closed: boolean;
}

export async function buildFile(format: MeshFormat, parts: Part[]): Promise<MeshFile> {
  // STL and OBJ hold one body: the boxes of every part together
  const wanted = format === "3mf" ? parts : [fuse(parts)];
  const meshes = [];
  for (const { name, color, boxes, scale } of wanted) meshes.push({ name, color, mesh: await buildMesh(boxes, scale) });
  return {
    blob: format === "3mf" ? threeMF(meshes) : format === "obj" ? objText(meshes) : stlBinary(meshes[0].mesh),
    triangles: meshes.reduce((s, m) => s + m.mesh.tris.length / 3, 0),
    pieces: meshes.map((m) => m.mesh.pieces),
    closed: meshes.every((m) => m.mesh.closed),
  };
}
