// What the print-and-use card says about the design on screen: how to print it, where to stand and what each direction
// opens. Everything is worked out from the design; nothing on it was measured. Tested in useCard.test.ts.
import type { Certificate } from "@tqr/tri-core";
import { t } from "@/i18n";
import { useStudio, type Design } from "@/store";
import { farDistanceCm } from "@/three/geometry";
import { formatDistance } from "@/three/live";
import { contentTitle } from "./content";
import { Notice } from "./export/errors";
import { content, payload } from "./solve";
import { isStale } from "./stale";
import { TILE } from "./tile";

/**
 * Where each of the sculpture's codes is seen the right way round, as a direction in the printed file's axes (x right,
 * y back, z up). From the opposite end of the axis the same code is a mirror image.
 */
export const SIDES = [[0, 0, 1], [0, -1, 0], [1, 0, 0]] as const;

/** reading angles of the tile, from simulation: the sides from this far above the table, the top this far off vertical */
export const TILE_ANGLES = { from: 35, to: 55, top: 15 };

export interface Stand {
  /** untranslated name of the direction */
  name: string;
  /** what its code opens; null for a wall or a logo */
  what: string | null;
  where: string;
  /** false when the check of the design says this code may not read */
  ok: boolean;
}

export interface CardData {
  kind: "sil" | "tile";
  name: string;
  /** label and value pairs */
  facts: [string, string][];
  print: string[];
  use: string[];
  stands: Stand[];
  distance: string;
}

const clip = (s: string, n: number) => {
  const c = Array.from(s.replace(/\s+/g, " ").trim());
  return c.length > n ? c.slice(0, n - 1).join("") + "…" : c.join("");
};

/** a web address as it is; anything else by its type and main field, so no Wi-Fi password can be read off the card */
export function whatOpens(design: Design, i: number): string {
  const text = content(design, i), c = design.content[i], link = payload(design, i);
  const what = /^https?:/i.test(text) ? text : contentTitle(c.type, c.fields);
  return link === text ? clip(what, 110) : `${clip(link, 60)} → ${clip(what, 70)}`;
}

const cm = (mm: number) => (mm / 10).toFixed(1);
const size = (w: number, h: number, d: number) => t("{w} × {h} × {d} cm", { w: cm(w), h: cm(h), d: cm(d) });
const title = (name: string) => clip(name, 60) || "tqr";

/** throws a Notice when there is no finished model that matches the settings */
export function cardData(name: string): CardData {
  const { model, design, result, generatedWith, moduleMm } = useStudio.getState();
  if (model === "tile") return tileCard(name, moduleMm.tile);
  if (!result || !generatedWith) throw new Notice(t("請先產生模型。"));
  if (isStale(design, generatedWith)) throw new Notice(t("設定改過了，請先重新生成，說明卡才會和模型一致。"));
  const { n } = result, mm = moduleMm.sil, side = n * mm, strut = mm / Math.max(2, Math.round(100 / design.strut)); // as exported (mesh.ts)
  const loose = generatedWith.method === "free", light = cm((n + 8) * mm);
  const where = [t("頂面"), t("切片軟體裡朝自己的那一側（-Y）"), t("切片軟體裡的右側（+X）")];
  return {
    kind: "sil",
    name: title(name),
    facts: [
      [t("尺寸"), size(side, side, side)],
      [t("模組邊長"), `${mm} mm`],
      [t("QR 版本"), t("版本 {v}（{n}×{n} 格）", { v: result.version, n })],
      [t("容錯率"), generatedWith.level],
    ],
    print: [
      loose ? t("材料：格體彼此不相連，要封在透明材料裡，例如雙材質光固化或雷射內雕。") : t("材料：不透光的深色線材或樹脂，單色就可以。"),
      ...(result.struts ? [t("最細的支架寬 {w} mm，切片前先確認你的機器印得出來。", { w: +strut.toFixed(2) })] : []),
      t("方向：照檔案的方向列印，Z 軸朝上的那一面就是上方的碼。懸空的格體可能需要支撐，拆除時小心不要弄斷細支架。"),
    ],
    use: [
      t("背光：在成品後面放一片均勻的白光，例如全白的螢幕或燈箱，至少 {w} × {w} cm，並把周圍的燈調暗。", { w: light }),
      t("把手機放在圖上的位置，正對那一面，用望遠鏡頭或變焦讓碼佔滿畫面。"),
      t("讀上方的碼時，把成品轉過來讓頂面朝向手機，光源放在底面後方。"),
      t("從對面看到的是鏡像，有些手機讀不到。"),
    ],
    stands: result.kinds.map((kind, i) => ({
      name: ["上方", "前方", "側面"][i],
      what: kind === "qr" ? whatOpens(design, i) : null,
      where: kind === "qr" ? where[i] : t(kind === "wall" ? "這一面是牆，不是 QR" : "這一面是 Logo，不是 QR"),
      ok: kind !== "qr" || (result.evals[i] as Certificate).ok,
    })),
    distance: formatDistance(farDistanceCm(n, mm)),
  };
}

const QUIET = 4; // light modules around the tile's code, part of its size

function tileCard(name: string, mm: number): CardData {
  const { dims, vox, links } = TILE, u = (vox * mm) / 5, n = Math.round((dims[0] * vox) / 5) - 2 * QUIET, a = TILE_ANGLES;
  const side = t("從這一側往下斜 {a}° 到 {b}° 看", { a: a.from, b: a.to });
  return {
    kind: "tile",
    name: title(name),
    facts: [
      [t("尺寸"), size(dims[0] * u, dims[1] * u, dims[2] * u)],
      [t("模組邊長"), `${mm} mm`],
      [t("QR 版本"), t("版本 {v}（{n}×{n} 格）", { v: (n - 17) / 4, n })],
    ],
    print: [
      t("材料：一深一淺兩色霧面線材，對比越高越好。3MF 檔已分成兩個零件，可以用雙色印表機。"),
      t("方向：平放列印，格子的開口朝上。"),
    ],
    use: [
      t("平放在桌上，不需要背光。光線要均勻，避免反光和陰影。"),
      t("上方的碼：從正上方看，偏離垂直不超過約 {c}°。", { c: a.top }),
      t("四邊的碼：站在那一側，往下斜 {a}° 到 {b}° 看。", { a: a.from, b: a.to }),
      t("這些角度來自模擬，還沒有用實物確認過。"),
    ],
    stands: ([["T", "俯視"], ["N", "北面"], ["E", "東面"], ["S", "南面"], ["W", "西面"]] as const).map(([k, label]) => ({
      name: label, what: links[k], where: k === "T" ? t("正上方，偏離垂直 {c}° 以內", { c: a.top }) : side, ok: true,
    })),
    distance: t("約 {cm} cm", { cm: Math.round((30 * mm) / 5) }),
  };
}
