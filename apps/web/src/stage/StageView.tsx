import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useStudio } from "@/store";
import { Stage } from "@/three/Stage";
import { cmToSlider, sliderToCm } from "@/three/live";
import { RightColumn } from "./RightColumn";
import { ControlBar } from "./ControlBar";
import { BusyOverlay } from "./BusyOverlay";
import { Hint, ScanAnnouncer } from "./Hint";
import { StaleBadge } from "./StaleBadge";
import { DisplayMode } from "./DisplayMode";
import { live, subscribeLive } from "@/three/live";
import { scheduleScan } from "@/lib/scan";
import { maxDistance } from "@/lib/useMaxDistance";
import { isCompact } from "@/lib/compact";
import { useRun } from "@/lib/useRun";

/**
 * The 3D view with its overlays. Owns three behaviours of the stage as a whole:
 * full screen (the Fullscreen API, or filling the window where a sandbox blocks it), the clean view (every control
 * hidden; the eye shows only while the pointer moves, for up to 2 s at rest), and zoom (wheel, trackpad pinch and
 * two-finger touch pinch all move the distance slider).
 */
export function StageView() {
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const display = useStudio((s) => s.display);
  const clean = useStudio((s) => s.clean) || display;
  const { busy } = useRun();
  const setClean = useStudio((s) => s.setClean);
  const [fullscreen, setFullscreen] = useState(false);
  const [maxi, setMaxi] = useState(false);
  const [hot, setHot] = useState(false);
  const hotTimer = useRef(0);
  const lastPoint = useRef("");

  // ---- clean view: the eye appears on a real move (browsers also send moves with an unchanged position after a
  // layout change), goes after 2 s without moving, and goes at once when the pointer leaves
  const wake = useCallback(() => {
    setHot(true);
    clearTimeout(hotTimer.current);
    hotTimer.current = window.setTimeout(() => setHot(false), 2000);
  }, []);
  const onPointerMove = (e: React.PointerEvent) => {
    const p = e.clientX + "," + e.clientY;
    if (p === lastPoint.current) return;
    lastPoint.current = p;
    wake();
  };
  const onPointerLeave = () => {
    lastPoint.current = "";
    clearTimeout(hotTimer.current);
    setHot(false);
  };
  const toggleClean = () => {
    const next = !clean;
    setClean(next);
    if (next) {
      clearTimeout(hotTimer.current);
      setHot(false); // hiding clears the eye straight away
    }
  };

  // ---- scanning: once the view settles (or often, lightly, while it spins), and whenever the model or look changes
  useEffect(() => {
    const last = new THREE.Vector3(NaN, NaN, NaN);
    let lastCm = NaN;
    return subscribeLive(() => {
      const s = useStudio.getState();
      if (last.distanceToSquared(live.dir) < 1e-8 && lastCm === s.camera.distanceCm) return;
      last.copy(live.dir);
      lastCm = s.camera.distanceCm;
      if (s.camera.spin) scheduleScan(150, true);
      else scheduleScan(220);
    });
  }, []);
  const result = useStudio((s) => s.result), tile = useStudio((s) => s.tile.model), model = useStudio((s) => s.model), lookName = useStudio((s) => s.look.look), print = useStudio((s) => s.print);
  useEffect(() => scheduleScan(120), [result, tile, model, lookName, print]);

  // ---- on a phone the Generate button is far below the stage: bring the view back when a solve starts
  useEffect(() => {
    if (!busy || !isCompact() || window.scrollY === 0) return;
    const r = view.current!.getBoundingClientRect();
    if (r.top >= 0 && r.bottom <= window.innerHeight) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    view.current!.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  }, [busy]);

  // ---- full screen
  useEffect(() => {
    const sync = () => {
      const on = document.fullscreenElement === box.current;
      setFullscreen(on);
      if (!on) useStudio.setState({ display: false });
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (setMaxi(false), useStudio.setState({ display: false }));
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  const toggleFullscreen = async () => {
    if (fullscreen || maxi) {
      setMaxi(false);
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      return;
    }
    try {
      if (!box.current?.requestFullscreen) throw new Error("no fullscreen");
      await box.current.requestFullscreen();
    } catch {
      setMaxi(true); // blocked (e.g. inside a sandboxed frame): fill the window instead
    }
  };

  // ---- the display mode always fills the screen
  const leave = async () => {
    useStudio.setState({ display: false });
    setMaxi(false);
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    if (display && !document.fullscreenElement) void toggleFullscreen();
  }, [display]);

  // ---- zoom = camera distance
  useEffect(() => {
    const el = box.current!;
    const nudge = (dv: number) => {
      const s = useStudio.getState(), max = maxDistance(s), v = Math.max(0, Math.min(1000, cmToSlider(s.camera.distanceCm, max) + dv));
      s.setCamera({ distanceCm: sliderToCm(v, max) });
    };
    const onWheel = (e: WheelEvent) => {
      if (!(e.target instanceof HTMLCanvasElement)) return;
      e.preventDefault(); // keeps the page (and a pinch's browser zoom) still
      const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      nudge(px * (e.ctrlKey ? 3 : 0.4));
    };
    let pinch = 0;
    const gap = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onStart = (e: TouchEvent) => { if (e.touches.length === 2) pinch = gap(e.touches); };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinch) return;
      const g = gap(e.touches);
      nudge(((-1000 * Math.log(g / pinch)) / Math.log(50)) * 1.5);
      pinch = g;
    };
    const onEnd = (e: TouchEvent) => { if (e.touches.length < 2) pinch = 0; };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
    };
  }, []);

  return (
    <div
      ref={box}
      id="stage"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onPointerDown={(e) => e.target instanceof HTMLCanvasElement && !(e.target as HTMLElement).closest('[role=img]') && useStudio.getState().setCamera({ spin: null })}
      className={`stage area-stage relative min-h-0 min-w-0 overflow-hidden rounded-lg border border-rule bg-sunk max-[900px]:flex max-[900px]:flex-col ${clean ? "clean" : ""} ${hot ? "hot" : ""} ${maxi ? "maxi !fixed inset-0 z-50 rounded-none! border-0!" : ""} [&:fullscreen]:rounded-none [&:fullscreen]:border-0`}
    >
      {/* one column: a square view, the controls in the flow under it */}
      <div ref={view} className="stage-view absolute inset-0 max-[900px]:relative max-[900px]:inset-auto max-[900px]:aspect-square max-[900px]:w-full max-[900px]:flex-none max-[900px]:scroll-mt-2">
        <Stage />
        {!display && <Hint />}
        <StaleBadge />
        <ScanAnnouncer />
      </div>
      <BusyOverlay />
      <ControlBar />
      {display && <DisplayMode onExit={() => void leave()} />}
      {!display && <RightColumn fullscreen={fullscreen || maxi} onFullscreen={toggleFullscreen} onHide={toggleClean} />}
    </div>
  );
}
