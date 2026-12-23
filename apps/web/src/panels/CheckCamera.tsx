import { useEffect, useRef, useState } from "react";
import { Note, buttonClass } from "@/components/Panel";
import { cameraError, type Read } from "@/lib/checkPiece";
import { readPicture } from "@/lib/scan";
import { t, useT } from "@/i18n";

const SIDE = 1280; // longest side of a frame that is read
const PAUSE_MS = 80; // between frames, so the page and the phone stay cool
// what one frame after the other tries: the whole picture or its middle half (a small code far away), at which size (px)
// and how blurred (hairline gaps and struts need it)
const TRIES: [middle: boolean, side: number, blur: number][] = [[false, SIDE, 0], [true, 500, 2], [true, SIDE, 0], [false, 1000, 4], [true, 1000, 4]];

interface Zoom {
  min: number;
  max: number;
  step?: number;
}

/** The rear camera, on only between the visitor's tap on start and stop (or closing the panel, or leaving the page). */
export function CheckCamera({ onStart, onReads }: { onStart(): void; onReads(reads: Read[]): void }) {
  useT();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const run = useRef(0); // counts starts and stops: anything still waiting for an older one gives up
  const report = useRef(onReads);
  useEffect(() => void (report.current = onReads));
  const [state, setState] = useState<"off" | "starting" | "on">("off");
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const [zoomAt, setZoomAt] = useState(1);

  const release = () => {
    run.current++;
    stream.current?.getTracks().forEach((x) => x.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  };
  const stop = (why = "") => {
    release();
    setState("off");
    setZoom(null);
    setError(why);
  };

  useEffect(() => {
    const hidden = () => document.hidden && stream.current && stop();
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      release();
    };
  }, []);

  const start = async () => {
    setError("");
    if (!window.isSecureContext) return setError("相機只能在 https 網頁使用。請改用 https 網址，或改用照片。");
    if (!navigator.mediaDevices?.getUserMedia) return setError("這個瀏覽器不支援相機，可以改用照片。");
    const id = ++run.current;
    setState("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
      if (id !== run.current) return s.getTracks().forEach((x) => x.stop()); // closed while the browser was asking
      stream.current = s;
      const [track] = s.getVideoTracks();
      track.addEventListener("ended", () => id === run.current && stop("相機中斷了，可以再按一次開始。"));
      const el = video.current!;
      el.srcObject = s;
      await el.play();
      if (id !== run.current) return;
      const range = (track.getCapabilities?.() as { zoom?: Zoom } | undefined)?.zoom;
      if (range && range.max > range.min) {
        setZoom(range);
        setZoomAt((track.getSettings() as { zoom?: number }).zoom ?? range.min);
      }
      setState("on");
      onStart();
    } catch (e) {
      if (id === run.current) stop(cameraError((e as Error).name));
      return;
    }
    try {
      await watch(id);
    } catch {
      if (id === run.current) stop("讀碼程式無法載入。請重新整理頁面後再試一次。");
    }
  };

  const watch = async (id: number) => {
    const el = video.current!, cv = document.createElement("canvas"), g = cv.getContext("2d", { willReadFrequently: true })!;
    for (let i = 0; id === run.current; i++) {
      const [middle, side, blur] = TRIES[i % TRIES.length], share = middle ? 0.5 : 1;
      const w = el.videoWidth * share, h = el.videoHeight * share, k = Math.min(1, SIDE / Math.max(w, h));
      if (w && h) {
        cv.width = Math.round(w * k);
        cv.height = Math.round(h * k);
        g.drawImage(el, (el.videoWidth - w) / 2, (el.videoHeight - h) / 2, w, h, 0, 0, cv.width, cv.height);
        const reads = await readPicture(g.getImageData(0, 0, cv.width, cv.height), [[side, blur]]);
        if (id !== run.current) return;
        if (reads.length) report.current(reads);
      }
      await new Promise((r) => setTimeout(r, PAUSE_MS));
    }
  };

  const changeZoom = (value: number) => {
    setZoomAt(value);
    void stream.current?.getVideoTracks()[0].applyConstraints({ advanced: [{ zoom: value } as MediaTrackConstraintSet] }).catch(() => {});
  };

  const live = state === "on";
  return (
    <div className="flex flex-col gap-2">
      <div className={`relative overflow-hidden rounded-md bg-sunk ${live ? "" : "hidden"}`}>
        <video ref={video} id="checkVideo" playsInline muted aria-label={t("相機畫面")} className="block w-full" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-1/4 rounded border-2 border-accent/80" />
      </div>
      {live && zoom && (
        <label className="flex items-center gap-2 text-[12.5px] text-muted">
          {t("變焦")}
          <input type="range" id="checkZoom" min={zoom.min} max={zoom.max} step={zoom.step || 0.1} value={zoomAt} onChange={(e) => changeZoom(+e.target.value)} className="min-w-0 flex-1 accent-accent" />
        </label>
      )}
      <button type="button" id="checkCamera" className={`${buttonClass} pointer-coarse:min-h-11`} disabled={state === "starting"} onClick={() => (live ? stop() : void start())}>
        {t(live ? "停止相機" : state === "starting" ? "正在開啟相機…" : "用相機檢查")}
      </button>
      {live && <Note>{t("把一個方向的碼對準中間的框，讀到就會打勾。太小就靠近、變焦，或用望遠鏡頭拍照後改用照片。")}</Note>}
      <div role="alert">{error && <Note tone="bad">{t(error)}</Note>}</div>
    </div>
  );
}
