// Why an export failed, in words. Errors cross the worker boundary with only their name and message.
import { t } from "@/i18n";

/** a message already written for the user */
export class Notice extends Error {
  name = "Notice";
}

/** the mesh library or its worker could not be loaded */
export class LibraryError extends Error {
  name = "LibraryError";
}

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
