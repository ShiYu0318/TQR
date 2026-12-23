// What the output panel says after an export: what is in the file, or why there is none.
import { t } from "@/i18n";
import type { MeshFile } from "./job";

/** an allocation failed: JavaScript array or string limits, or WebAssembly memory */
export function isOutOfMemory(e: unknown): boolean {
  return /out of memory|\boom\b|alloc|enlarge memory|invalid (typed )?array (buffer )?length|invalid string length|maximum size exceeded/i.test((e as Error)?.message ?? String(e));
}

export function errorText(e: unknown): string {
  const { name, message = String(e) } = (e ?? {}) as Partial<Error>;
  if (name === "Notice") return message;
  if (isOutOfMemory(e)) return t("記憶體不足，無法產生這個檔案。請關閉其他分頁，或改用較小的 QR 版本後再試。");
  if (name === "LibraryError") return t("無法載入網格函式庫（需要網路）。請重新整理後再試。");
  return t("產生檔案失敗：{e}", { e: message.split("\n")[0] });
}

/** the file, its size, and what the finished mesh was found to be: closed or not, and how many separate solids */
export function meshSummary(name: string, { blob, triangles, pieces, closed }: MeshFile): string {
  const file = t("已下載 {f}：{t} 個三角形，約 {kb} KB。", { f: name, t: triangles.toLocaleString(), kb: Math.round(blob.size / 1024) });
  const found = !closed
    ? t("注意：網格有未封閉的邊，切片前請先修復。")
    : pieces.length > 1
      ? t("網格封閉，各零件分別有 {n} 個獨立實體。", { n: pieces.join(" + ") })
      : pieces[0] > 1
        ? t("網格封閉，有 {n} 個互不相連的實體。", { n: pieces[0] })
        : t("網格封閉，是單一實體。");
  return file + " " + found;
}
