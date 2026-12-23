import { useMemo, useRef, useState } from "react";
import { useStudio } from "@/store";
import { Labelled, Note, Panel, buttonClass } from "@/components/Panel";
import { EMPTY, logJson, record, targets, twins, type Entry, type Read, type Session, type Source, type Target } from "@/lib/checkPiece";
import { payloadPreview } from "@/lib/content";
import { saveBlob } from "@/lib/export/formats";
import { loadImage } from "@/lib/loadImage";
import { readPicture } from "@/lib/scan";
import { t, useT } from "@/i18n";
import { msg, say, type Message } from "@/i18n/message";
import { CheckCamera } from "./CheckCamera";

/** what a photo is tried at: longest side in px and blur radius; hairline gaps and struts need the blur */
const PHOTO_TRIES: [number, number][] = [[1600, 0], [500, 2], [1000, 4], [1000, 2], [1600, 4], [3000, 0], [3000, 6]];
const PHOTO_SIDE = 3000;

async function readPhoto(file: File): Promise<{ reads: Read[]; ms: number }> {
  const img = await loadImage(file), k = Math.min(1, PHOTO_SIDE / Math.max(img.width, img.height));
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(img.width * k));
  cv.height = Math.max(1, Math.round(img.height * k));
  const g = cv.getContext("2d")!;
  g.fillStyle = "#fff"; // behind transparent pictures
  g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(img, 0, 0, cv.width, cv.height);
  const picture = g.getImageData(0, 0, cv.width, cv.height), start = performance.now();
  return { reads: await readPicture(picture, PHOTO_TRIES), ms: performance.now() - start };
}

/** Read the printed piece with the phone's camera or from photos and tick off each direction, all on this device. */
export function CheckPanel() {
  const model = useStudio((s) => s.model), design = useStudio((s) => s.design);
  useT();
  const list = useMemo(() => targets(model, design), [model, design]);
  // other contents or another model: what was read before says nothing about it
  return (
    <Panel id="check" title="檢查列印成品" side="right">
      {list.length ? <Check key={model + JSON.stringify(list)} list={list} /> : <Note>{t("請先填好每個方向的內容。")}</Note>}
    </Panel>
  );
}

// kept while the panel is closed, for the design it belongs to
let kept: { of: string; session: Session } = { of: "", session: EMPTY };

function Check({ list }: { list: Target[] }) {
  useT();
  const of = JSON.stringify(list);
  const [session, setSession] = useState<Session>(kept.of === of ? kept.session : EMPTY);
  const now = useRef(session);
  const mark = useRef(0); // when the camera started or last read something new
  const [note, setNote] = useState<{ text: Message | Message[]; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const same = twins(list);

  const save = (s: Session) => {
    now.current = s;
    kept = { of, session: s };
    setSession(s);
  };
  const names = (e: Entry) => e.directions.map((k) => t(list.find((x) => x.key === k)!.name)).join(t("、"));

  const add = (reads: Read[], source: Source, ms: number): Message[] => {
    const before = now.current, next = record(before, list, reads, source, ms);
    if (next === before) return [];
    save(next);
    const added = next.log.filter((e) => !before.log.includes(e)), good = added.filter((e) => !e.mirrored && e.directions.length);
    const back = added.find((e) => e.mirrored && e.directions.length);
    const stranger = added.some((e) => !e.directions.length) && reads.find((r) => !list.some((x) => x.text === r.text));
    return [
      ...good.map((e) => msg("讀到{x}。", { x: names(e) })),
      ...(back ? [msg(useStudio.getState().model === "sil" ? "讀到{x}的鏡像：你在看它的背面，有些手機讀不到。請到對面再讀一次。" : "讀到{x}的鏡像：照片可能左右翻轉了，例如用了自拍鏡頭。請用後鏡頭再拍一次。", { x: names(back) })] : []),
      ...(stranger ? [msg("讀到的 QR 碼不屬於這個設計的任何方向：{x}", { x: payloadPreview(stranger.text) })] : []),
    ];
  };

  const fromCamera = (reads: Read[]) => {
    const said = add(reads, "camera", performance.now() - mark.current);
    if (!said.length) return;
    mark.current = performance.now();
    setNote({ text: said });
  };

  const fromPhotos = async (files: File[]) => {
    setBusy(true);
    setNote(null);
    const said: Message[] = [];
    let bad = false;
    for (const f of files)
      try {
        const { reads, ms } = await readPhoto(f);
        if (reads.length) said.push(...add(reads, "photo", ms));
        else said.push(msg("「{f}」裡讀不到 QR 碼。拍正一點、讓碼佔滿畫面，背景要亮而均勻。", { f: f.name })), (bad = true);
      } catch {
        said.push(msg("無法讀取「{f}」。請改用 PNG、JPG 或 WebP 圖片。", { f: f.name }));
        bad = true;
      }
    setBusy(false);
    setNote({ text: said, bad });
  };

  const json = () => {
    const { model, moduleMm } = useStudio.getState();
    return logJson(session, list, { model, moduleMm: moduleMm[model] });
  };
  const copy = () => {
    const failed = () => setNote({ text: msg("無法複製，請改用下載。"), bad: true });
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(json()).then(() => setNote({ text: msg("已複製紀錄。") }), failed);
    else failed();
  };
  const done = list.filter((x) => session.seen[x.key] === "read").length;

  return (
    <>
      <Labelled
        topic="檢查列印成品"
        info={
          <>
            <p>{t("用手機打開這個設計，再用後鏡頭或照片讀列印好的成品，看每個方向是不是讀到對的內容。")}</p>
            <p>{t("打勾只代表這台裝置在這個距離和光線下讀到了，換一支手機或換個環境結果可能不同。")}</p>
          </>
        }
      >
        <span className="text-[12.5px] text-muted">{t("已讀到 {a} / {b} 個方向", { a: done, b: list.length })}</span>
      </Labelled>
      <ul id="checkList" className="m-0 flex list-none flex-col gap-0.75 p-0">
        {list.map((x) => {
          const seen = session.seen[x.key];
          return (
            <li key={x.key} data-status={seen ?? "none"} className="grid grid-cols-[1em_auto_minmax(0,1fr)] items-baseline gap-2 rounded-md border border-rule bg-sunk px-2 py-1 text-[12.5px]">
              <span aria-hidden="true" className={seen === "read" ? "text-accent" : seen ? "text-warn" : "text-muted"}>{seen === "read" ? "✓" : seen ? "!" : "·"}</span>
              <b className="font-semibold">{t(x.name)}</b>
              <span className="truncate text-right text-[11.5px] text-muted">{t(seen === "read" ? "讀到了" : seen ? "只讀到鏡像" : "還沒讀到")}</span>
            </li>
          );
        })}
      </ul>
      {same.length > 0 && <Note tone="warn">{t("{x}的內容相同，讀碼時分不出是哪一個，會一起打勾。", { x: same.map((x) => t(x.name)).join(t("、")) })}</Note>}
      <CheckCamera onStart={() => (mark.current = performance.now())} onReads={fromCamera} />
      <button type="button" id="checkPhoto" className={`${buttonClass} pointer-coarse:min-h-11`} disabled={busy} aria-busy={busy} onClick={() => file.current?.click()}>
        {t(busy ? "讀取照片中…" : "用照片檢查")}
      </button>
      <input
        ref={file}
        type="file"
        id="checkFile"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // the same photo can be picked again
          if (files.length) void fromPhotos(files);
        }}
      />
      <Note>{t("影像只在這台裝置上處理，不會上傳，也不會儲存。")}</Note>
      <div id="checkMsg" aria-live="polite" className={`flex flex-col gap-1 text-xs leading-snug break-words empty:hidden ${note?.bad ? "text-bad" : "text-ink"}`}>
        {note && [note.text].flat().map((m, i) => <span key={i}>{say(m)}</span>)}
      </div>
      {session.log.length > 0 && (
        <details className="text-[12.5px]">
          <summary className="cursor-pointer text-muted">{t("讀取紀錄（{n}）", { n: session.log.length })}</summary>
          <ol id="checkLog" className="m-0 mt-1.5 flex max-h-40 list-none flex-col gap-0.5 overflow-y-auto p-0 text-[11.5px] text-muted tabular-nums">
            {session.log.map((e, i) => (
              <li key={i}>
                {[names(e) || t("不屬於這個設計"), t(e.source === "camera" ? "相機" : "照片"), t("{s} 秒", { s: (e.ms / 1000).toFixed(1) }), e.mirrored && t("左右相反"), e.inverted && t("深淺相反")].filter(Boolean).join(" · ")}
              </li>
            ))}
          </ol>
          <div className="mt-2 flex gap-2">
            <button type="button" id="checkCopy" className={buttonClass} onClick={copy}>{t("複製紀錄")}</button>
            <button type="button" id="checkSave" className={buttonClass} onClick={() => saveBlob(new Blob([json()], { type: "application/json" }), "tqr-check.json")}>{t("下載 JSON")}</button>
            <button type="button" id="checkReset" className={buttonClass} onClick={() => (save(EMPTY), setNote(null))}>{t("重新檢查")}</button>
          </div>
          <Note>{t("相機的秒數從開始或上一次讀到算起，照片的秒數是解碼時間。紀錄檔不含碼的內容。")}</Note>
        </details>
      )}
    </>
  );
}
