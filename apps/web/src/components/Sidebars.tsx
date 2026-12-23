import { useStudio } from "@/store";
import { useRun } from "@/lib/useRun";
import { ContentPanel } from "@/panels/ContentPanel";
import { RedirectPanel } from "@/panels/RedirectPanel";
import { StructurePanel } from "@/panels/StructurePanel";
import { LookPanel } from "@/panels/LookPanel";
import { CenterLogoPanel } from "@/panels/CenterLogoPanel";
import { TileContentPanel } from "@/panels/TileContentPanel";
import { OutputPanel } from "@/panels/OutputPanel";
import { SocialPanel } from "@/panels/SocialPanel";
import { CheckPanel } from "@/panels/CheckPanel";
import { PrintPanel } from "@/panels/PrintPanel";
import { SharePanel } from "@/panels/SharePanel";
import { DesignsPanel } from "@/panels/DesignsPanel";
import { redo, undo, useHistory } from "@/lib/history";
import { PanelIcon } from "@/components/Panel";
import { useT } from "@/i18n";
import { say } from "@/i18n/message";

function HistoryButtons() {
  const past = useHistory((h) => h.past.length > 0), future = useHistory((h) => h.future.length > 0), t = useT();
  const look = "flex w-11 flex-none cursor-pointer items-center justify-center rounded-lg border border-rule bg-sunk text-ink hover:enabled:border-muted disabled:cursor-default disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
  return (
    <>
      <button type="button" id="undo" disabled={!past} onClick={undo} aria-label={t("復原設定")} title={t("復原設定（Ctrl／⌘＋Z）")} className={look}>
        <PanelIcon>
          <path d="M5.5 3 2.5 6l3 3" />
          <path d="M2.5 6H9a4 4 0 0 1 0 8H6" />
        </PanelIcon>
      </button>
      <button type="button" id="redo" disabled={!future} onClick={redo} aria-label={t("重做設定")} title={t("重做設定（Ctrl／⌘＋Shift＋Z）")} className={look}>
        <PanelIcon>
          <path d="m10.5 3 3 3-3 3" />
          <path d="M13.5 6H7a4 4 0 0 0 0 8h3" />
        </PanelIcon>
      </button>
    </>
  );
}

/** Left column: design panels that scroll, and the one main action pinned below them. */
export function LeftSidebar() {
  const model = useStudio((s) => s.model);
  const { busy, message, start } = useRun();
  const sil = model === "sil";
  const t = useT();
  return (
    <aside className="area-left flex min-h-0 flex-col" aria-label={t("設計")}>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain [scrollbar-color:var(--color-rule)_transparent] scrollbar-thin max-[900px]:overflow-visible">
        {sil ? <ContentPanel /> : <TileContentPanel />}
        {sil && <RedirectPanel />}
        <StructurePanel />
        <LookPanel />
        {sil && <CenterLogoPanel />}
      </div>
      <div className="flex flex-none flex-col gap-1.5 pt-3" id="genActions">
        {message && (
          <p className="m-0 text-xs leading-snug text-warn" role="status">
            {say(message)}
          </p>
        )}
        <div className="flex gap-2">
          <HistoryButtons />
          <button
            type="button"
            id="gen"
            disabled={busy}
            onClick={start}
            className="min-w-0 flex-1 cursor-pointer rounded-lg border border-accent bg-accent px-2.5 py-2.75 text-[15px] font-bold tracking-[.06em] text-accent-ink disabled:cursor-wait disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {t("生成")}
          </button>
        </div>
      </div>
    </aside>
  );
}

/** Right column: output and sharing. */
export function RightSidebar() {
  const t = useT();
  return (
    <aside className="area-right flex min-h-0 flex-col gap-3 overflow-y-auto scrollbar-thin" aria-label={t("輸出與分享")}>
      <DesignsPanel />
      <PrintPanel />
      <OutputPanel />
      <SocialPanel />
      <CheckPanel />
      <SharePanel />
    </aside>
  );
}
