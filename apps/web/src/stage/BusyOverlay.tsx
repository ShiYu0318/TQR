import { useEffect, useState, type ReactNode } from "react";
import { useStudio } from "@/store";
import { cancelGenerate, generate } from "@/lib/actions";
import { msg } from "@/i18n/message";
import { useT } from "@/i18n";

const button = "cursor-pointer rounded-md border px-4 py-1.75 font-body text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

function Elapsed({ since }: { since: number }) {
  const t = useT();
  const [now, setNow] = useState(since);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [since]);
  // the seconds stay out of the live region: a screen reader would read every one of them
  return <span aria-hidden="true" className="text-xs text-muted tabular-nums">{t("已經過 {s} 秒", { s: Math.max(0, Math.floor((now - since) / 1000)) })}</span>;
}

function Cover({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-3 grid place-items-center bg-[rgba(13,17,23,.65)] p-4 font-mono text-sm text-ink">
      <div className="flex flex-col items-center gap-2.5 rounded-lg border border-rule bg-panel px-6 py-4 text-center">{children}</div>
    </div>
  );
}

/** Over the sculpture while it is being computed (never over the tile, which needs no solver), or when a restored
 *  design would take long and waits for a go-ahead. */
export function BusyOverlay() {
  const t = useT();
  const sil = useStudio((s) => s.model === "sil");
  const busy = useStudio((s) => s.busy);
  const since = useStudio((s) => s.busySince);
  const ask = useStudio((s) => s.ask);
  if (!sil || (!busy && !ask)) return null;
  if (busy)
    return (
      <Cover>
        <span role="status">{t("生成中…")}</span>
        <Elapsed since={since} />
        <button type="button" id="cancelGen" className={`${button} border-rule bg-sunk hover:border-muted`} onClick={() => cancelGenerate(msg("已取消這次生成。"))}>
          {t("取消")}
        </button>
      </Cover>
    );
  return (
    <Cover>
      <p role="status" className="m-0 max-w-90 font-body text-[13px] leading-snug">{t("這個設計的 QR 較大，計算可能要十幾秒到數分鐘，所以沒有自動開始。")}</p>
      <button type="button" id="askGen" className={`${button} border-accent bg-accent font-bold text-accent-ink`} onClick={() => void generate({ iso: true })}>
        {t("生成")}
      </button>
    </Cover>
  );
}
