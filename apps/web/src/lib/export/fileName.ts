/**
 * A file name (without extension) safe on every system: no control, broken or invisible direction characters, none of
 * \ / : * ? " < > |, no spaces at the ends and no dots at the end, not a Windows device name, and short enough with an
 * extension for the 255-byte limit. Empty means "tqr".
 */
export function fileBase(name: string): string {
  let s = name
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cs}\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, "")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .trim();
  const bytes = new TextEncoder();
  while (bytes.encode(s).length > 200) s = Array.from(s).slice(0, -1).join("");
  s = s.replace(/[\s.]+$/, "");
  // Windows reserves these with any extension, so "con.stl" and "con.v2.stl" are both refused
  if (/^(con|prn|aux|nul|com[\d¹²³]|lpt[\d¹²³]|conin\$|conout\$)\s*(\.|$)/i.test(s)) s = "_" + s;
  return s || "tqr";
}
