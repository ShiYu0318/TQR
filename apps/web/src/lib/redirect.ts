// Changeable links without a server: a printed code holds a short address on a site the visitor controls, and a small
// static page there forwards to the real content. The design keeps the real contents; only what gets encoded changes.
// Tested in redirect.test.ts.
import { t } from "@/i18n";
import { zipStore } from "./export/formats";

export interface Redirect {
  on: boolean;
  /** the site's address as typed; readBase() checks it */
  base: string;
}

/** the last part of each view's short address, one letter to keep the code small */
export const CODES = ["a", "b", "c"];
export const MAX_BASE = 200;

/** the text as an http(s) address, or null for anything else (javascript:, data:, no host, a login in the address) */
function webAddress(text: string): URL | null {
  try {
    const u = new URL(text.trim());
    return /^https?:$/.test(u.protocol) && u.hostname && !u.username && !u.password ? u : null;
  } catch {
    return null;
  }
}

/** the base address without its closing slash, or null when no page can be put below it */
export function readBase(text: string): string | null {
  const s = text.trim();
  if (!s || s.length > MAX_BASE) return null;
  const u = webAddress(/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^/]+:\d+(\/|$)/.test(s) ? s : "https://" + s);
  if (!u || s.includes("?") || s.includes("#") || !/\.|^localhost$/.test(u.hostname)) return null;
  return u.href.replace(/\/+$/, "");
}

export const shortLink = (base: string, view: number) => base + "/" + CODES[view];

/** where a view's page forwards to, or null when its content is no web address or is one of the short addresses itself */
export function forwardTarget(content: string, base: string): string | null {
  const u = webAddress(content);
  if (!u) return null;
  const bare = (u.origin + u.pathname).replace(/\/(index\.html)?$/, "");
  return CODES.some((_, i) => shortLink(base, i) === bare) ? null : u.href;
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** the page of one short address: forwards on its own without JavaScript, with a link in case the browser does not */
export function forwardPage(target: string, lang: string): string {
  const to = escapeHtml(target);
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=${to}">
<title>${escapeHtml(t("正在前往連結"))}</title>
</head>
<body>
<p>${escapeHtml(t("正在前往："))}<a href="${to}">${to}</a></p>
</body>
</html>
`;
}

export interface Page {
  view: number;
  name: string;
  link: string;
  target: string;
}

/** how to put the pages online and how to change them later; `direct` names the views whose content is in the code itself */
export function readme(base: string, pages: Page[], direct: string[]): string {
  const lines = [
    t("TQR 可改內容的連結"),
    "",
    t("印出來的 QR 碼只放短網址。這些網頁負責把短網址轉到真正的內容："),
    ...pages.map((p) => `  ${p.name}: ${p.link} -> ${p.target}  (${CODES[p.view]}/index.html)`),
    ...(direct.length ? [t("這些方向的內容直接寫在碼裡，之後不能改：{x}", { x: direct.join(t("、")) })] : []),
    "",
    t("怎麼上線（以 GitHub Pages 為例）"),
    t("1. 解壓縮後，把每個字母的資料夾連同裡面的 index.html 上傳到這個網址對應的位置：{base}/", { base }),
    t("   例如 https://user.github.io/q 對應 user 帳號裡名叫 q 的儲存庫的最上層。"),
    t("2. 在儲存庫的 Settings > Pages 選擇要發布的分支。"),
    t("3. 列印之前，用瀏覽器逐一打開上面的短網址，確認都會轉到正確的內容。"),
    "",
    t("之後要改內容"),
    t("打開那個方向的 index.html，把舊網址全部換成新網址，再上傳一次；或在 TQR Studio 改內容後重新下載這個壓縮檔。網站可能要等幾分鐘才更新。印好的碼不用重印。"),
    "",
    t("請注意"),
    t("- 網站關閉、改名或移除這些檔案後，印好的碼就打不開。"),
    t("- 每個設計請用不同的網址，否則新的網頁會蓋掉舊的，已經印好的碼會轉到別的內容。"),
    t("- 能修改這個網站的人，就能決定這些碼會打開什麼。"),
  ];
  return lines.join("\r\n") + "\r\n";
}

/** the files to upload: one folder per short address, and the instructions */
export function forwardZip(base: string, pages: Page[], direct: string[], lang: string): Blob {
  const enc = new TextEncoder();
  return zipStore([
    ...pages.map((p) => ({ name: `${CODES[p.view]}/index.html`, data: enc.encode(forwardPage(p.target, lang)) })),
    // the byte order mark lets older Windows editors show Chinese
    { name: "README.txt", data: enc.encode("\ufeff" + readme(base, pages, direct)) },
  ]);
}
