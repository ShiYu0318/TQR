import { useEffect, useState, type ReactNode } from "react";
import { useStudio } from "@/store";
import { say } from "@/i18n/message";
import { useT } from "@/i18n";

const button = "flex-none cursor-pointer rounded-md border border-rule bg-sunk px-2.5 py-1 text-[12.5px] text-ink hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

function Card({ text, onDismiss, children }: { text: string; onDismiss(): void; children?: ReactNode }) {
  const t = useT();
  return (
    <div className="pointer-events-auto flex max-w-full items-center gap-2.5 rounded-lg border border-rule bg-panel py-2 pr-2 pl-3.5 text-[13px] leading-snug shadow-lg shadow-black/40">
      <span className="min-w-0">{text}</span>
      {children}
      <button type="button" className={button} onClick={onDismiss}>
        {t("關閉")}
      </button>
    </div>
  );
}

const NOTICE_MS = 12_000;
const dismiss = () => useStudio.setState({ notice: null });

/** Messages about the whole page, on top of everything: a new version, a shared link that was opened or could not be read. */
export function Notices() {
  const t = useT();
  const notice = useStudio((s) => s.notice);
  const update = useStudio((s) => s.update);
  const [later, setLater] = useState<typeof update>(null); // the update the viewer put off
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(dismiss, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 top-3 z-60 flex flex-col items-center gap-2 max-[900px]:top-auto max-[900px]:bottom-4">
      {update && update !== later && (
        <Card text={t("新版本已可用。重新載入後生效，編輯中的設計會保留。")} onDismiss={() => setLater(() => update)}>
          <button type="button" id="updateApp" className={`${button} border-accent text-accent`} onClick={update}>
            {t("重新載入")}
          </button>
        </Card>
      )}
      {notice && <Card text={say(notice)} onDismiss={dismiss} />}
    </div>
  );
}
