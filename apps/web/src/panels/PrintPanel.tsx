import { useMemo } from "react";
import { useStudio } from "@/store";
import { Field, Label, Labelled, Note, Panel, inputClass } from "@/components/Panel";
import { Term } from "@/components/Info";
import { PROCESSES, PROCESS_IDS, printChecks, sculptureShape, smallestModule, tileShape, type ProcessId } from "@/lib/print";
import { TILE } from "@/lib/tile";
import { t, useT } from "@/i18n";
import { say } from "@/i18n/message";

const wideButton =
  "pointer-coarse:min-h-10 w-full cursor-pointer rounded-md border border-rule bg-sunk px-2.5 py-1.75 text-[13px] text-ink hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** Which process prints it, whether the model at this size is within what that process can do, and one click to get there. */
export function PrintPanel() {
  const model = useStudio((s) => s.model);
  const result = useStudio((s) => s.result);
  const moduleMm = useStudio((s) => s.moduleMm[s.model]);
  const strut = useStudio((s) => s.design.strut);
  const print = useStudio((s) => s.print);
  const setPrint = useStudio((s) => s.setPrint);
  const setModuleMm = useStudio((s) => s.setModuleMm);
  useT();
  const process = PROCESSES[print.process];
  const shape = useMemo(() => (model === "tile" ? tileShape(TILE.vox) : result && sculptureShape(result, strut / 100)), [model, result, strut]);
  const size = model === "tile" ? TILE.dims.map((d) => (d * TILE.vox * moduleMm) / 5) : result ? Array(3).fill(result.n * moduleMm) : null;
  const checks = shape && size && printChecks(shape, process, moduleMm, size);
  const smallest = shape && smallestModule(shape, process);
  return (
    <Panel id="print" title="列印" side="right">
      <Field
        label="製程"
        htmlFor="process"
        inline={false}
        info={
          <>
            <p>{t("以下是常見的起始值，不是任何一台機器的規格。請以你的印表機和材料的資料為準。")}</p>
            {PROCESS_IDS.map((id) => {
              const p = PROCESSES[id];
              return (
                <Term key={id} name={t(p.name)}>
                  {t("支架 {strut}、貼合的薄牆 {wall}、空隙 {gap}、層高 {layer} mm；成型範圍 {b} mm", { strut: p.strut, wall: p.wall, gap: p.gap, layer: p.layer, b: p.build.join(" × ") })}
                </Term>
              );
            })}
          </>
        }
      >
        <select id="process" className={inputClass} value={print.process} onChange={(e) => setPrint({ process: e.target.value as ProcessId })}>
          {PROCESS_IDS.map((id) => (
            <option key={id} value={id}>
              {t(PROCESSES[id].name)}
            </option>
          ))}
        </select>
      </Field>
      <Note>{t("用常見的起始值估計，請以印表機自己的資料為準。還沒有實際列印驗證過。")}</Note>
      {!checks && <Note>{t("請先產生模型。")}</Note>}
      {checks && (
        <div className="flex flex-col gap-1.5">
          <Labelled topic="印得出來嗎" info={<p>{t("比對的是下載檔裡的實際尺寸。印得出來不等於掃得到：尺寸越大，要站得越遠。")}</p>}>
            <Label>{t("印得出來嗎")}</Label>
          </Labelled>
          <ul className="m-0 flex list-none flex-col gap-1 p-0" id="printChecks">
            {checks.map((c) => (
              <li key={c.id} data-check={c.id} data-ok={c.ok} className="flex items-baseline gap-1.5 text-xs leading-snug">
                <b className={`flex-none font-mono text-[11px] ${c.ok ? "text-accent" : "text-warn"}`}>{t(c.ok ? "通過" : "注意")}</b>
                <span className={c.ok ? "text-muted" : "text-ink"}>{say(c.text)}</span>
              </li>
            ))}
          </ul>
          {smallest === null ? (
            <Note tone="warn">{t("這種製程要超過 20 mm 的模組才印得出來，請換一種製程或加粗支架。")}</Note>
          ) : (
            smallest !== moduleMm && (
              <button type="button" id="smallestModule" className={wideButton} onClick={() => setModuleMm(model, smallest!)}>
                {t("改用印得出來的最小模組：{x} mm", { x: smallest! })}
              </button>
            )
          )}
        </div>
      )}
    </Panel>
  );
}
