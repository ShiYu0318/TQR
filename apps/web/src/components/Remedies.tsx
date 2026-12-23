import { useMemo } from "react";
import type { Certificate, Result } from "@tqr/tri-core";
import { useStudio, type Design } from "@/store";
import { generate } from "@/lib/actions";
import { PATTERNS, diagnose, nextCoverableVersion, type Fault } from "@/lib/diagnose";
import { prepare } from "@/lib/solve";
import { t, useT } from "@/i18n";

const VIEW_NAMES = ["上方", "前方", "側面"];
const THIN = 10;
const button =
  "cursor-pointer rounded-md border border-rule bg-sunk px-2 py-0.5 text-xs text-ink hover:border-accent hover:text-accent disabled:cursor-wait disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent max-[900px]:min-h-10 pointer-coarse:min-h-10";

/** the failed views of the model on screen and the version to try next; empty while every view passes */
export function useFaults(result: Result | null, made: Design | null) {
  return useMemo(() => {
    const none = { faults: [] as Fault[], version: null as number | null };
    if (!result || !made || result.evals.every((e, i) => e.ok || result.kinds[i] !== "qr")) return none;
    try {
      const faults = diagnose(result, prepare(made).spec);
      return { faults, version: faults.length ? nextCoverableVersion(made, result.version) : null };
    } catch {
      return none;
    }
  }, [result, made]);
}

/** what is wrong with one view, under its row */
export function FaultNote({ fault, cert }: { fault: Fault; cert: Certificate }) {
  useT();
  const wrong = Object.entries(fault.patterns).map(([k, count]) => t("{p} {count} 格", { p: t(PATTERNS[+k]), count }));
  return (
    <p className="m-0 basis-full text-xs leading-snug text-muted">
      {wrong.length > 0 && t("有錯的圖案：{list}。", { list: wrong.join(t("、")) })}
      {fault.impossible > 0
        ? t("其中 {count} 格不可能蓋住：它背後的每個位置，都會壓到別的方向必須留白的功能圖案。這組內容用目前的版本做不到。", { count: fault.impossible })
        : fault.blocked > 0 && t("其中 {count} 格沒有合法的格體蓋得住：它背後的每個位置，都要別的方向犧牲一格，這次沒有做到。", { count: fault.blocked })}
      {fault.overCap && t("改錯的碼字超過可更正的上限：{u}。", { u: cert.blockErrors.map((b, j) => `${b}/${cert.cap[j]}`).join(t("、")) })}
    </p>
  );
}

/** changes that can make the failed views pass, one click each */
export function Remedies({ faults, version, made, struts }: { faults: Fault[]; version: number | null; made: Design; struts: number }) {
  const strut = useStudio((s) => s.design.strut);
  const busy = useStudio((s) => s.busy);
  const setDesign = useStudio((s) => s.setDesign);
  useT();
  if (!faults.length) return null;
  const retry = (patch: Partial<Design>) => {
    setDesign(patch);
    void generate({ iso: true });
  };
  const covered = made.relaxed && made.method.startsWith("bridge") && faults.some((f) => f.patterns[2] || f.patterns[3] || f.patterns[4]);
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-warn/50 px-2.5 py-2" id="remedies">
      <span className="text-xs leading-snug text-muted">
        {t("{v}沒有通過檢查，可以這樣改：", { v: faults.map((f) => t(VIEW_NAMES[f.view])).join(t("、")) })}
        {faults.some((f) => f.blocked) && t("換一個內容（例如少一個字的短網址）也會換掉整組圖案。")}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {version && (
          <button type="button" disabled={busy} className={button} onClick={() => retry({ version })}>
            {t("改用版本 {v}", { v: version })}
          </button>
        )}
        {covered && (
          <button type="button" disabled={busy} className={button} onClick={() => retry({ relaxed: false })}>
            {t("不讓橋接壓過圖案")}
          </button>
        )}
        {!made.method.startsWith("bridge") && (
          <button type="button" disabled={busy} className={button} onClick={() => retry({ method: "bridge+strut" })}>
            {t("改用「格體橋接＋細支架」")}
          </button>
        )}
        {struts > 0 && strut > THIN && (
          <button type="button" className={button} title={t("支架不影響這項檢查，但越細越不會擋住讀碼。")} onClick={() => setDesign({ strut: THIN })}>
            {t("支架改細到 {p}%", { p: THIN })}
          </button>
        )}
      </div>
    </div>
  );
}
