import { Component, type ErrorInfo, type ReactNode } from "react";
import { clearDraft } from "@/lib/draft";
import { t } from "@/i18n";
import { buttonClass } from "./Panel";

/** Instead of a blank page when rendering fails: reload, or drop the draft that may be the cause. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main role="alert" className="mx-auto mt-[15vh] flex max-w-110 flex-col gap-3 rounded-lg border border-rule bg-panel p-5">
        <h1 className="m-0 font-display text-lg font-bold">{t("頁面發生錯誤")}</h1>
        <p className="m-0 text-[13px] leading-relaxed text-muted">{t("重新載入通常就能恢復。如果一載入就又出錯，可以清除目前編輯中的設計，從預設設計開始；已儲存的設計不受影響。")}</p>
        <code className="rounded-md bg-sunk px-2.5 py-1.5 text-xs break-all text-muted">{String(this.state.error?.message ?? this.state.error)}</code>
        <button type="button" className={buttonClass} onClick={() => location.reload()}>
          {t("重新載入")}
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => {
            clearDraft();
            location.reload();
          }}
        >
          {t("清除編輯中的設計並重新開始")}
        </button>
      </main>
    );
  }
}
