import { useMemo, useState } from "react";
import { useStudio, type Design } from "@/store";
import { Field, Note, Panel, buttonClass, inputClass } from "@/components/Panel";
import { saveBlob } from "@/lib/export/formats";
import { forwardTarget, forwardZip, MAX_BASE, readBase, shortLink, type Page } from "@/lib/redirect";
import { content, payload } from "@/lib/solve";
import { qrVersion } from "@/lib/qr";
import { msg, say, type Message } from "@/i18n/message";
import { t, useT } from "@/i18n";

const VIEW_NAMES = ["上方", "前方", "側面"];

/** the smallest version that holds every text, or null when one is too long */
function versionOf(texts: string[], level: Design["level"]): number | null {
  try {
    return Math.max(...texts.map((x) => qrVersion(x, level)));
  } catch {
    return null;
  }
}

/** Let the printed codes hold short addresses on the visitor's own site, and make the pages that forward them. */
export function RedirectPanel() {
  const design = useStudio((s) => s.design), setDesign = useStudio((s) => s.setDesign);
  const lang = useStudio((s) => s.lang);
  const [done, setDone] = useState<Message | null>(null);
  useT();
  const { redirect } = design, base = readBase(redirect.base);
  const set = (patch: Partial<typeof redirect>) => {
    setDone(null);
    setDesign({ redirect: { ...redirect, ...patch } });
  };
  const views = useMemo(() => Array.from({ length: design.mode === "3qr" ? 3 : 2 }, (_, i) => i), [design.mode]);
  const [before, after] = useMemo(() => {
    const full = { ...design, redirect: { ...design.redirect, on: true } };
    return [versionOf(views.map((i) => content(design, i)), design.level), versionOf(views.map((i) => payload(full, i)), design.level)];
  }, [design, views]);
  const rows = views.map((view) => ({ view, text: content(design, view), target: base && forwardTarget(content(design, view), base) }));
  const pages: Page[] = base ? rows.flatMap((r) => (r.target ? [{ view: r.view, name: t(VIEW_NAMES[r.view]), link: shortLink(base, r.view), target: r.target }] : [])) : [];

  const save = () => {
    if (!base) return;
    const direct = rows.filter((r) => !r.target).map((r) => t(VIEW_NAMES[r.view]));
    saveBlob(forwardZip(base, pages, direct, lang === "zh" ? "zh-Hant" : "en"), "tqr-links.zip");
    setDone(msg("已下載 {f}。", { f: "tqr-links.zip" }));
  };
  const v = (x: number | null) => (x === null ? t("放不下") : "v" + x);

  return (
    <Panel id="redirect" title="可改內容的連結" side="left">
      <label className="flex cursor-pointer items-start gap-2 text-[12.5px] leading-snug">
        <input type="checkbox" id="redirectOn" className="mt-0.5 accent-accent" checked={redirect.on} onChange={(e) => set({ on: e.target.checked })} />
        {t("碼裡只放短網址，印好後還能換內容")}
      </label>
      {!redirect.on ? (
        <Note>{t("需要一個你自己的網站，例如 GitHub Pages。原本的內容會保留，隨時可以關掉。")}</Note>
      ) : (
        <>
          <Field
            label="你的網站網址"
            htmlFor="redirectBase"
            inline={false}
            info={
              <>
                <p>{t("短網址會放在這個網址下面，例如 https://user.github.io/q/a。網址越短，QR 碼越小。")}</p>
                <p>{t("每個設計請用不同的網址，否則新的網頁會蓋掉舊的，已經印好的碼會轉到別的內容。")}</p>
              </>
            }
          >
            <input
              id="redirectBase"
              type="url"
              inputMode="url"
              spellCheck={false}
              autoCapitalize="none"
              maxLength={MAX_BASE}
              placeholder="https://user.github.io/q"
              aria-invalid={!!redirect.base && !base}
              className={`${inputClass} font-mono text-[12.5px]`}
              value={redirect.base}
              onChange={(e) => set({ base: e.target.value })}
            />
          </Field>
          {!base ? (
            <Note tone={redirect.base ? "bad" : "warn"}>{t(redirect.base ? "這個網址不能用。請填 http 或 https 開頭的網址，不要包含 ? 或 #。" : "填好網址之前不能生成。")}</Note>
          ) : (
            <>
              <ul id="redirectList" className="m-0 flex list-none flex-col gap-1 p-0 text-[12.5px]">
                {rows.map((r) => (
                  <li key={r.view} className="grid grid-cols-[3.2em_minmax(0,1fr)] gap-2">
                    <b className="font-semibold">{t(VIEW_NAMES[r.view])}</b>
                    {r.target ? (
                      <span className="font-mono text-[11.5px] break-all text-accent">{shortLink(base, r.view)}</span>
                    ) : (
                      <span className="text-muted">{t(r.text ? "不是可以轉址的網址，內容直接寫在碼裡，之後不能改" : "（尚未填寫）")}</span>
                    )}
                  </li>
                ))}
              </ul>
              {pages.length > 0 && (
                <Note tone={after !== null && before !== null && after > before ? "warn" : undefined}>
                  <span id="redirectVersion">{t("內容需要的 QR 版本：{a} → {b}", { a: v(before), b: v(after) })}</span>
                  {after !== null && before !== null && after > before && " " + t("短網址比原本的內容長，模型會變大。")}
                </Note>
              )}
              <button type="button" id="redirectZip" className={buttonClass} disabled={!pages.length} onClick={save}>
                {t("下載轉址網頁（ZIP）")}
              </button>
              <Note>{t("把壓縮檔裡的檔案上傳到你的網站，步驟寫在 README.txt。列印前先逐一打開短網址，確認會轉到正確的內容。")}</Note>
            </>
          )}
          <Note tone="warn">{t("網站一旦關閉或搬家，印好的碼就打不開了。")}</Note>
          <p id="redirectMsg" aria-live="polite" className="m-0 text-xs leading-snug text-muted empty:hidden">
            {say(done)}
          </p>
        </>
      )}
    </Panel>
  );
}
