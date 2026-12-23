import { useEffect, useState } from "react";
import { useStudio } from "@/store";
import { Field, Labelled, Note, Panel, buttonClass, inputClass } from "@/components/Panel";
import { Term } from "@/components/Info";
import { FORMATS, download, sizeNote, type Format } from "@/lib/export";
import { errorText } from "@/lib/export/messages";
import { printCard } from "@/lib/printCard";
import { t, useT } from "@/i18n";

const VIEWS = { sil: ["上方", "前方", "側面"], tile: ["俯視", "北面", "東面", "南面", "西面"] };
/** the tile has codes on its faces, not silhouettes */
const TILE_LABEL: Partial<Record<Format, string>> = { "png-qr": "PNG（單一方向的 QR）", "svg-qr": "SVG（單一方向的 QR）" };

/** Module size, file format (meshes, the silhouette QR of one view, or the view), file name and the download button. */
export function OutputPanel() {
  const model = useStudio((s) => s.model);
  const mm = useStudio((s) => s.moduleMm[s.model]);
  const setModuleMm = useStudio((s) => s.setModuleMm);
  const result = useStudio((s) => s.result);
  useStudio((s) => s.moduleMm); // the size note follows every module size, and the tile
  useStudio((s) => s.tile.model);
  useT();
  const [format, setFormat] = useState<Format>("stl");
  const [view, setView] = useState(0);
  const [border, setBorder] = useState(4);
  const [name, setName] = useState("tqr");
  const [draft, setDraft] = useState(String(mm));
  const [busy, setBusy] = useState(false); // the file is being built, off the main thread
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: "" });

  useEffect(() => setDraft(String(mm)), [mm, model]);
  // the sculpture's side view is offered only when it is a QR
  const qr2d = format === "png-qr" || format === "svg-qr";
  const sideIsQr = result?.kinds[2] === "qr";
  const offered = (i: number) => model === "tile" || i < 2 || sideIsQr;
  useEffect(() => setView(0), [model, sideIsQr]);

  const run = async () => {
    setBusy(true);
    setMsg({ text: "" });
    try {
      setMsg({ text: await download({ format, name, view, border }) });
    } catch (e) {
      setMsg({ text: errorText(e), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const card = async () => {
    setMsg({ text: "" });
    try {
      await printCard(name);
    } catch (e) {
      setMsg({ text: errorText(e), bad: true });
    }
  };

  return (
    <Panel id="output" title="下載" side="right">
      <div className="flex flex-col gap-1.5 border-b border-rule pb-2.5">
        <Field label="模組邊長" htmlFor="modMM" info={<p>{t("模組邊長是一格的實際大小，決定模型的總尺寸。模型越大，要站得越遠，透視才不會把剪影拉歪：拍攝距離和實際尺寸成正比。")}</p>}>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              id="modMM"
              min={1}
              max={20}
              step={0.5}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (+e.target.value > 0) setModuleMm(model, +e.target.value);
              }}
              onBlur={() => setDraft(String(mm))}
              className={`${inputClass} w-20 tabular-nums`}
            />
            <span className="text-[12.5px] text-muted">mm</span>
          </div>
        </Field>
        <Note>{sizeNote()}</Note>
      </div>
      <Field label="檔名" htmlFor="outName" inline={false}>
        <input type="text" id="outName" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
      </Field>
      <Field
        label="檔案格式"
        htmlFor="outFmt"
        inline={false}
        info={
          <>
            <Term name="STL / OBJ">{t("整個模型合成一個網格，適合單色列印。")}</Term>
            <Term name="3MF">{t("3MF 含兩個零件，可直接用雙色印表機。")}</Term>
            <Term name={t("PNG（目前畫面）")}>{t("把畫面上看到的樣子存成圖片。")}</Term>
            {model === "sil" ? (
              <Term name={t("QR 剪影（PNG、SVG）")}>{t("檢查可解碼保證時用的模組圖案，方向和畫面上看到的一樣。")}</Term>
            ) : (
              <Term name={t("單一方向的 QR（PNG、SVG）")}>{t("那個方向的平面 QR 碼，轉的方向和畫面上看到的一樣。")}</Term>
            )}
          </>
        }
      >
        <select id="outFmt" className={inputClass} value={format} onChange={(e) => setFormat(e.target.value as Format)}>
          {FORMATS.map(([v, l]) => (
            <option key={v} value={v}>
              {t((model === "tile" && TILE_LABEL[v]) || l)}
            </option>
          ))}
        </select>
      </Field>
      {qr2d && (
        <div className="flex flex-col gap-1.5" id="out2dWrap">
          <Field label="哪個方向" htmlFor="outView">
            <select id="outView" className={inputClass} value={view} onChange={(e) => setView(+e.target.value)}>
              {VIEWS[model].map((l, i) => (
                <option key={i} value={i} disabled={!offered(i)}>
                  {t(l)}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-baseline justify-between gap-2.5">
            <Labelled topic="邊框（模組）" info={<p>{t("邊框是四周留白的模組數，QR 規格建議 4。")}</p>}>
              <span className="font-mono text-[11.5px] tracking-widest text-muted uppercase">{t("邊框（模組）")}</span>
            </Labelled>
            <span className="font-mono text-[13px] tabular-nums">{border}</span>
          </div>
          <input type="range" id="outBorder" aria-label={t("邊框（模組）")} min={0} max={8} value={border} onChange={(e) => setBorder(+e.target.value)} className="w-full accent-accent" />
        </div>
      )}
      <button
        type="button"
        id="dlBtn"
        disabled={busy}
        aria-busy={busy}
        onClick={() => void run()}
        className="mt-1 flex w-full items-center justify-center gap-2 cursor-pointer rounded-lg border border-accent bg-accent px-2.5 py-3 text-[15px] font-bold tracking-[.06em] text-accent-ink disabled:cursor-wait disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {busy && <span aria-hidden="true" className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
        {t(busy ? "產生檔案中…" : "下載")}
      </button>
      <Labelled topic="列印說明卡" info={<p>{t("一張 A4，寫著尺寸、列印建議、要站在哪裡看，以及每個方向的內容。會打開瀏覽器的列印視窗，也可以存成 PDF。")}</p>}>
        <button type="button" id="cardBtn" className={buttonClass} onClick={() => void card()}>
          {t("列印說明卡")}
        </button>
      </Labelled>
      <p id="dlMsg" aria-live="polite" className={`m-0 min-h-lh text-xs leading-snug ${msg.bad ? "text-bad" : "text-muted"}`}>
        {msg.text}
      </p>
    </Panel>
  );
}
