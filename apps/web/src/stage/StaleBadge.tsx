import { useStudio } from "@/store";
import { generate } from "@/lib/actions";
import { useStale } from "@/lib/useStale";
import { useT } from "@/i18n";
import { tap } from "./ControlBar";

/** says that the sculpture on screen is older than the settings, with the way to bring it up to date */
export function StaleBadge() {
  const stale = useStale();
  const busy = useStudio((s) => s.busy);
  const clean = useStudio((s) => s.clean);
  const t = useT();
  if (!stale || clean) return null;
  return (
    <div
      id="stale"
      className="absolute top-2.5 left-2.5 z-2 flex max-w-[calc(100%-150px)] flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-lg border border-warn bg-[rgba(13,17,23,.88)] px-3 py-1.5 text-[13px] leading-snug text-warn backdrop-blur-md max-[900px]:top-auto max-[900px]:right-2 max-[900px]:bottom-2 max-[900px]:left-2 max-[900px]:max-w-none max-[900px]:flex-nowrap max-[900px]:justify-between"
    >
      <span role="status">{t("設定已更改，尚未重新生成")}</span>
      <button
        type="button"
        disabled={busy}
        onClick={() => void generate({ iso: true })}
        className={`${tap} flex-none cursor-pointer rounded-md border border-accent bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-ink disabled:cursor-wait disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
      >
        {t("重新生成")}
      </button>
    </div>
  );
}
