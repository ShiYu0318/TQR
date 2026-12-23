import { useEffect, useRef, useState } from "react";
import { throttleLatest } from "@/lib/throttle";
import { useStudio } from "@/store";
import { useStale } from "@/lib/useStale";
import { useT } from "@/i18n";

/**
 * Centred along the top edge; speaks only when there is nothing of this model to scan here: no model yet, still
 * reading, where to turn for a code, or the decoder found no link of this model (with the reason). While a link decodes it stays quiet and the
 * link column lights instead.
 */
export function Hint() {
  const model = useStudio((s) => s.model);
  const result = useStudio((s) => s.result);
  const scan = useStudio((s) => s.scan);
  const clean = useStudio((s) => s.clean);
  const stale = useStale();
  const t = useT();
  let main: string, sub: string;
  if (model === "sil" && !result) (main = t("還沒有模型")), (sub = t("填好各方向的內容後按「生成」"));
  else if (!scan.ready) (main = t("讀取中…")), (sub = "");
  else if (scan.key) return null;
  else if (scan.text) (main = scan.text), (sub = t(scan.reason));
  else if (scan.turn) (main = ""), (sub = t(scan.reason));
  else (main = t("這個角度沒有解出碼")), (sub = t(scan.reason, scan.vars));
  return (
    <div
      id="hint"
      aria-hidden="true"
      className={`pointer-events-none absolute ${stale ? "top-14" : "top-2.5"} left-1/2 z-2 flex w-max max-w-[calc(100%-210px)] -translate-x-1/2 flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5 rounded-full border border-rule bg-[rgba(13,17,23,.78)] px-3.5 py-1.5 text-center text-[13px] text-ink backdrop-blur-md transition-[opacity,visibility] duration-200 max-[900px]:top-2 max-[900px]:left-2 max-[900px]:max-w-[calc(100%-162px)] max-[900px]:translate-x-0 max-[900px]:rounded-xl max-[900px]:px-2.5 max-[900px]:text-left max-[900px]:justify-start ${clean ? "invisible opacity-0" : ""}`}
    >
      {main && <b className="font-semibold break-all">{main}</b>}
      {sub && <span className="text-xs text-muted">{sub}</span>}
    </div>
  );
}

const SAY_MS = 2000;

/** The latest scan result for screen readers. It changes several times a second while the model turns, so it is throttled. */
export function ScanAnnouncer() {
  const model = useStudio((s) => s.model);
  const result = useStudio((s) => s.result);
  const scan = useStudio((s) => s.scan);
  const t = useT();
  const [said, setSaid] = useState("");
  const out = useRef<ReturnType<typeof throttleLatest<string>>>(null);
  useEffect(() => {
    const o = (out.current = throttleLatest(SAY_MS, setSaid));
    return () => o.stop();
  }, []);
  const why = t(scan.reason, scan.vars);
  const text =
    !scan.ready || (model === "sil" && !result) ? "" : scan.key ? t("讀到：{u}", { u: scan.text! }) : scan.turn ? why : (scan.text ?? t("這個角度沒有解出碼")) + " " + why;
  useEffect(() => out.current?.push(text), [text]);
  return (
    <p id="scanSaid" aria-live="polite" className="sr-only">
      {said}
    </p>
  );
}
