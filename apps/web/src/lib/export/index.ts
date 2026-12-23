// What the output panel downloads: printable meshes of the model on screen, the silhouette QR of one view, or the view.
import { useStudio } from "@/store";
import { cellFacts } from "@/three/colouring";
import { farDistanceCm, occupiedCells } from "@/three/geometry";
import { captureView } from "@/three/Scanner";
import { TILE_VIEWS } from "@/lib/tile";
import { tileCode } from "@/lib/tileSolve";
import { currentExtras } from "@/lib/extras";
import { t } from "@/i18n";
import { casingPart } from "./casing";
import { Notice } from "./errors";
import { fileBase } from "./fileName";
import { saveBlob } from "./formats";
import { sculptureParts, tileParts, type Part } from "./mesh";
import { meshSummary } from "./messages";
import { standPart } from "./stand";
import { silhouetteImage, silhouettePng, silhouetteSvg } from "./twoD";
import { buildInWorker } from "./worker";

export type Format = "stl" | "obj" | "3mf" | "png-view" | "png-qr" | "svg-qr";
export const FORMATS: [Format, string][] = [
  ["stl", "STL（整個模型）"],
  ["obj", "OBJ（整個模型）"],
  ["3mf", "3MF（雙色零件）"],
  ["png-view", "PNG（目前畫面）"],
  ["png-qr", "PNG（QR 剪影）"],
  ["svg-qr", "SVG（QR 剪影）"],
];
export const VIEW_FILE = { sil: ["top", "front", "side"], tile: ["top", "north", "east", "south", "west"] };

export interface ExportOptions {
  format: Format;
  /** file name without extension */
  name: string;
  /** 2D QR: which view (an index into VIEW_FILE) and how many light modules around it */
  view: number;
  border: number;
}

class NoModel extends Notice {
  constructor() {
    super(t("請先產生模型。"));
  }
}

/** the overall size, and for the sculpture how far away its silhouettes read */
export function sizeNote(): string {
  const { model, moduleMm, result, tile } = useStudio.getState();
  const cm = (x: number) => (x / 10).toFixed(1);
  if (model === "tile") {
    const u = (tile.model.vox * moduleMm.tile) / 5, d = tile.model.dims;
    return t("總尺寸 {w} × {h} × {d} cm。", { w: cm(d[0] * u), h: cm(d[1] * u), d: cm(d[2] * u) });
  }
  if (!result) return "";
  const side = cm(result.n * moduleMm.sil);
  return (
    t("總尺寸 {w} × {h} × {d} cm。", { w: side, h: side, d: side }) +
    " " +
    t("剪影要在約 {m} m 外拍攝。", { m: (farDistanceCm(result.n, moduleMm.sil) / 100).toFixed(0) })
  );
}

/** the printable parts of the model on screen; the clear casing needs a format that keeps parts apart */
export function modelParts(format: Format = "3mf"): Part[] {
  const { model, moduleMm, result, design, look, tile } = useStudio.getState();
  if (model === "tile") return tileParts(tile.model, moduleMm.tile, look.colors);
  if (!result) throw new NoModel();
  const cells = occupiedCells(result), facts = cellFacts(result, cells);
  const finder = new Set(cells.filter((_, i) => facts.finder[i]));
  const parts = sculptureParts(result, design.strut / 100, moduleMm.sil, finder, look.colors), { stand, casingMm } = currentExtras();
  if (stand) parts.push(standPart(stand));
  if (casingMm && format === "3mf") parts.push(casingPart(result, moduleMm.sil, casingMm));
  return parts;
}

/** build and save the file; returns the line the panel shows */
export async function download(o: ExportOptions): Promise<string> {
  const base = fileBase(o.name);
  if (o.format === "png-view") {
    if (!captureView) throw new Notice(t("畫面還沒準備好。"));
    const name = base + "-view.png";
    saveBlob(await captureView(), name);
    return t("已下載 {f}。", { f: name });
  }
  if (o.format === "png-qr" || o.format === "svg-qr") {
    const { model, result, tile } = useStudio.getState();
    if (model === "sil" && !result) throw new NoModel();
    const { n, S } = model === "tile" ? tileCode(tile.model, TILE_VIEWS[o.view]) : silhouetteImage(result!, o.view);
    const name = `${base}-${VIEW_FILE[model][o.view]}.${o.format === "svg-qr" ? "svg" : "png"}`;
    saveBlob(o.format === "svg-qr" ? new Blob([silhouetteSvg(n, S, o.border)], { type: "image/svg+xml" }) : await silhouettePng(n, S, o.border), name);
    return t("已下載 {f}。", { f: name });
  }
  const file = await buildInWorker(o.format, modelParts(o.format)), name = `${base}.${o.format}`;
  saveBlob(file.blob, name);
  return meshSummary(name, file);
}
