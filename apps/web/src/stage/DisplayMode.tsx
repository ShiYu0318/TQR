import { useEffect, useState } from "react";
import { useStudio } from "@/store";
import { currentStops } from "@/lib/clip";
import { payloadPreview } from "@/lib/content";
import { tourAt } from "@/lib/tour";
import { tourClock } from "@/three/SpinDriver";
import { subscribeLive } from "@/three/live";
import { useT } from "@/i18n";

/** the tour goes on this long after a visitor last touched the model */
const IDLE_MS = 8000;

/**
 * For a screen at a booth or in a shop: the model fills the display, turns to each code and waits there to be scanned.
 * Visitors may turn it themselves; the tour then goes on by itself. The screen is kept awake where the browser allows it.
 */
export function DisplayMode({ onExit }: { onExit(): void }) {
  const t = useT();
  const spin = useStudio((s) => s.camera.spin), title = useStudio((s) => s.clip.title.trim());
  const [stop, setStop] = useState<number | null>(null);
  const stops = currentStops(), at = stop === null ? undefined : stops[stop];

  useEffect(() => {
    const { setCamera } = useStudio.getState();
    setCamera({ spin: "tour" });
    return () => setCamera({ spin: null });
  }, []);

  useEffect(() => {
    if (spin === "tour") return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => useStudio.getState().setCamera({ spin: "tour" }), IDLE_MS);
    };
    wait();
    addEventListener("pointermove", wait);
    return () => {
      clearTimeout(timer);
      removeEventListener("pointermove", wait);
    };
  }, [spin]);

  // the code being held; nothing while the model turns
  useEffect(() => {
    if (spin !== "tour") return setStop(null);
    return subscribeLive(() => {
      const all = currentStops();
      if (!all.length) return;
      const p = tourAt(all, useStudio.getState().clip, tourClock.seconds);
      setStop(p.near > 0.8 ? p.stop : null);
    });
  }, [spin]);

  useEffect(() => {
    let lock: WakeLockSentinel | undefined, gone = false;
    const hold = () => {
      if (document.visibilityState === "visible")
        navigator.wakeLock?.request("screen").then((l) => (gone ? void l.release() : void (lock = l)), () => {}); // refused on low battery
    };
    hold(); // the browser lets go whenever the page is hidden
    document.addEventListener("visibilitychange", hold);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, []);

  return (
    <div id="display" className="pointer-events-none absolute inset-0 z-3 flex flex-col items-center justify-between p-[4vmin] max-[900px]:pt-15">
      <p className="m-0 rounded-xl bg-[rgba(13,17,23,.88)] px-[2.4vmin] py-[1vmin] text-center text-[clamp(18px,4vmin,48px)] leading-tight font-bold text-ink">{title || t("對準 QR 碼掃描")}</p>
      <p className={`m-0 flex max-w-full items-baseline gap-[1.6vmin] rounded-xl bg-[rgba(13,17,23,.88)] px-[2.4vmin] py-[1vmin] text-[clamp(15px,3vmin,34px)] transition-opacity duration-300 ${at ? "" : "opacity-0"}`}>
        <b className="flex-none text-accent">{at && t(at.name)}</b>
        <span className="truncate font-mono">{at && payloadPreview(at.link).replace(/^https?:\/\//, "")}</span>
      </p>
      <button type="button" id="displayExit" onClick={onExit} className="pointer-events-auto absolute top-2 right-2 min-h-10 cursor-pointer rounded-lg border border-rule bg-[rgba(13,17,23,.82)] px-3 text-[13px] text-muted opacity-60 hover:border-accent hover:text-accent hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent">
        {t("結束展示")}
      </button>
    </div>
  );
}
