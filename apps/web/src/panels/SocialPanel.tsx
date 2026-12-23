import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStudio } from "@/store";
import { Field, Labelled, Note, Panel, buttonClass, inputClass } from "@/components/Panel";
import { Segmented } from "@/components/Segmented";
import { currentStops, makeClip, type Clip } from "@/lib/clip";
import { HOLD_S, RATIOS, TITLE_MAX, TURN_S, clipSize, type ClipFormat } from "@/lib/clipSettings";
import { tourSeconds } from "@/lib/tour";
import { saveBlob } from "@/lib/export/formats";
import { errorText } from "@/lib/export/messages";
import { t, useT } from "@/i18n";
import { msg, say, type Message } from "@/i18n/message";

const FORMATS: [ClipFormat, string][] = [["video", "影片"], ["gif", "GIF"], ["set", "圖組"]];

function Slider({ id, label, value, range, onChange }: { id: string; label: string; value: number; range: readonly [number, number]; onChange(v: number): void }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2.5">
        <label htmlFor={id} className="text-[12.5px] text-muted">{t(label)}</label>
        <span className="font-mono text-[13px] tabular-nums">{t("{s} 秒", { s: value.toFixed(1) })}</span>
      </div>
      <input type="range" id={id} min={range[0]} max={range[1]} step={0.1} value={value} onChange={(e) => onChange(+e.target.value)} className="w-full accent-accent" />
    </div>
  );
}

function Check({ id, checked, onChange, children }: { id: string; checked: boolean; onChange(on: boolean): void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-[12.5px] leading-snug">
      <input type="checkbox" id={id} className="mt-0.5 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

const megabytes = (b: Blob) => (b.size / 1e6).toFixed(b.size < 1e6 ? 2 : 1);

function verdict({ unread, stops, ext }: Clip): { text: string; warn: boolean } {
  if (unread.length) return { warn: true, text: t("模擬掃描讀不到這些方向：{v}。請縮短內容讓 QR 變小，或改用剪影外觀再做一次。", { v: unread.map((v) => t(v)).join(t("、")) }) };
  return { warn: false, text: ext === "zip" ? t("{n} 張 QR 圖都通過模擬掃描。", { n: stops }) : t("{n} 個停頓都通過模擬掃描。", { n: stops }) };
}

/** Animations and pictures to post: the model turns to each code and waits there, so viewers can scan the post itself. */
export function SocialPanel() {
  useT();
  const clip = useStudio((s) => s.clip), setClip = useStudio((s) => s.setClip);
  const model = useStudio((s) => s.model), look = useStudio((s) => s.look), moduleMm = useStudio((s) => s.moduleMm);
  const result = useStudio((s) => s.result), tile = useStudio((s) => s.tile.model), print = useStudio((s) => s.print);
  const touring = useStudio((s) => s.camera.spin === "tour");
  const [share, setShare] = useState<number | null>(null); // progress while a file is being made
  const [made, setMade] = useState<{ clip: Clip; url: string } | null>(null);
  const [note, setNote] = useState<{ text: Message | string; bad?: boolean } | null>(null);
  const job = useRef<AbortController>(null);

  // a changed model would tear the animation: stop, and forget a file that no longer shows what is on screen
  useEffect(
    () => () => {
      job.current?.abort();
      setMade(null);
      setNote(null);
    },
    [model, look, moduleMm, result, tile, print],
  );
  useEffect(() => () => void (made && URL.revokeObjectURL(made.url)), [made]);

  const run = async () => {
    const mine = (job.current = new AbortController());
    useStudio.getState().setCamera({ spin: null });
    setMade(null);
    setNote(null);
    setShare(0);
    try {
      // starting an encoder can take seconds and cannot be interrupted, so cancelling does not wait for it
      const cancelled = new Promise<never>((_, rej) => mine.signal.addEventListener("abort", () => rej(mine.signal.reason)));
      const c = await Promise.race([cancelled, makeClip({ settings: clip, onProgress: (x) => mine.signal.aborted || setShare(x), signal: mine.signal })]);
      setMade({ clip: c, url: URL.createObjectURL(c.cover ?? c.blob) });
    } catch (e) {
      setNote(mine.signal.aborted ? { text: msg("已取消。") } : { text: errorText(e), bad: true });
    } finally {
      setShare(null);
    }
  };

  const fileName = made ? `tqr-${made.clip.ext === "zip" ? "set" : "tour"}-${clip.ratio.replace(":", "x")}.${made.clip.ext}` : "";
  const file = made && new File([made.clip.blob], fileName, { type: made.clip.blob.type });
  const canShare = !!file && !!navigator.canShare?.({ files: [file] });
  const systemShare = async () => {
    try {
      await navigator.share({ files: [file!], title: "TQR Studio" });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNote({ text: msg("無法開啟系統的分享選單，請改用下載。"), bad: true });
    }
  };

  const stops = currentStops().length, [w, h] = clipSize(clip.format, clip.ratio), still = clip.format === "set";
  const summary = still ? t("{n} 張 PNG，各 {w} × {h} px", { n: stops + 1, w, h }) : t("{s} 秒，{w} × {h} px，可循環播放", { s: tourSeconds(Math.max(1, stops), clip).toFixed(1), w, h });
  const checked = made && verdict(made.clip);

  return (
    <Panel id="social" title="動畫與社群圖" side="right">
      <Labelled
        topic="動畫與社群圖"
        info={
          <>
            <p>{t("模型會依序轉到每個掃得到的方向，停下來讓人掃，再轉到下一個。貼文裡的影片可以直接對著螢幕掃。")}</p>
            <p>{t("圖組是一張立體封面加上每個方向各一張，適合輪播貼文。")}</p>
            <p>{t("做好後會用瀏覽器裡的讀碼器檢查每個停頓。社群平台會再壓縮一次，發布後請用手機實際掃一遍。")}</p>
          </>
        }
      >
        <span className="text-[12.5px] text-muted">{t("種類")}</span>
      </Labelled>
      <Segmented label={t("種類")} value={clip.format} onChange={(format) => { setClip({ format }); setMade(null); }} options={FORMATS.map(([value, l]) => ({ value, label: t(l) }))} />
      <span className="text-[12.5px] text-muted">{t("畫面比例")}</span>
      <Segmented label={t("畫面比例")} value={clip.ratio} onChange={(ratio) => { setClip({ ratio }); setMade(null); }} options={RATIOS.map((value) => ({ value, label: value }))} />
      {!still && (
        <>
          <Slider id="clipHold" label="每個方向停留" value={clip.hold} range={HOLD_S} onChange={(hold) => setClip({ hold })} />
          <Slider id="clipTurn" label="轉到下一個" value={clip.turn} range={TURN_S} onChange={(turn) => setClip({ turn })} />
        </>
      )}
      <Field label="標題（可留空）" htmlFor="clipTitle" inline={false}>
        <input type="text" id="clipTitle" maxLength={TITLE_MAX} placeholder={t("例如：轉一轉，掃三個連結")} value={clip.title} onChange={(e) => setClip({ title: e.target.value })} className={inputClass} />
      </Field>
      <Check id="clipCaptions" checked={clip.captions} onChange={(captions) => setClip({ captions })}>{t("標出方向和內容")}</Check>
      <Check id="clipLogo" checked={clip.logo} onChange={(logo) => setClip({ logo })}>{t("加上 TQR 標誌")}</Check>
      {model === "sil" && look.look !== "sil" && (
        <Check id="clipSilhouette" checked={clip.silhouette} onChange={(silhouette) => setClip({ silhouette })}>{t("停下時換成剪影（比較好掃）")}</Check>
      )}
      <Note>{stops ? summary : t("請先產生模型。")}</Note>
      {share === null ? (
        <button type="button" id="clipMake" disabled={!stops} onClick={() => void run()} className="flex w-full cursor-pointer items-center justify-center rounded-lg border border-accent bg-accent px-2.5 py-2.5 text-[14px] font-bold tracking-[.06em] text-accent-ink disabled:cursor-default disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          {t(still ? "製作圖組" : "製作動畫")}
        </button>
      ) : (
        <div className="flex items-center gap-2.5">
          <progress id="clipProgress" aria-label={t("製作進度")} value={share} max={1} className="h-1.5 min-w-0 flex-1 appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-sunk [&::-webkit-progress-value]:bg-accent" />
          <span className="font-mono text-xs tabular-nums">{Math.round(share * 100)}%</span>
          <button type="button" id="clipCancel" className={`${buttonClass} flex-none!`} onClick={() => job.current?.abort()}>
            {t("取消")}
          </button>
        </div>
      )}
      <button type="button" id="clipPreview" className={buttonClass} disabled={!stops || share !== null} aria-pressed={touring} onClick={() => useStudio.getState().setCamera({ spin: touring ? null : "tour" })}>
        {t(touring ? "停止預覽" : "在畫面上預覽轉動")}
      </button>
      <Labelled topic="全螢幕展示" info={<p>{t("給攤位或店裡的螢幕用：模型填滿畫面，依上面的秒數輪流停在每個 QR 碼，螢幕不會休眠。訪客可以自己轉，放開 8 秒後繼續輪播。按 Esc 結束。")}</p>}>
        <button type="button" id="displayStart" className={buttonClass} disabled={!stops || share !== null} onClick={() => useStudio.setState({ display: true })}>
          {t("全螢幕展示")}
        </button>
      </Labelled>
      {made && (
        <div className="flex flex-col gap-2" id="clipResult">
          {made.clip.ext === "mp4" || made.clip.ext === "webm" ? (
            <video src={made.url} controls loop muted autoPlay playsInline className="max-h-80 w-full rounded border border-rule bg-sunk" />
          ) : (
            <img src={made.url} alt={t("成品預覽")} className="max-h-80 w-full rounded border border-rule bg-sunk object-contain" />
          )}
          <Note tone={checked!.warn ? "warn" : "ok"}>{checked!.text}</Note>
          <div className="flex gap-2">
            <button type="button" id="clipSave" className={buttonClass} onClick={() => saveBlob(made.clip.blob, fileName)}>
              {t("下載 {e}（{mb} MB）", { e: made.clip.ext.toUpperCase(), mb: megabytes(made.clip.blob) })}
            </button>
            {canShare && (
              <button type="button" id="clipShare" className={`${buttonClass} flex-none!`} onClick={() => void systemShare()}>
                {t("分享…")}
              </button>
            )}
          </div>
          {made.clip.ext === "webm" && <Note tone="warn">{t("這個瀏覽器只能做 WebM，有些社群平台不收；要 MP4 請改用新版的 Chrome、Edge 或 Safari。")}</Note>}
        </div>
      )}
      <p id="clipMsg" aria-live="polite" className={`m-0 text-xs leading-snug ${note?.bad ? "text-bad" : "text-muted"}`}>
        {note && (typeof note.text === "string" ? note.text : say(note.text))}
      </p>
    </Panel>
  );
}
