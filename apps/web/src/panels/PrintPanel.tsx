import { useEffect, useMemo, useState } from "react";
import { useStudio } from "@/store";
import { bodiesOf, standFor } from "@/lib/extras";
import { QUIET, standSize } from "@/lib/export/stand";
import { Field, Label, Labelled, Note, Panel, inputClass } from "@/components/Panel";
import { Term } from "@/components/Info";
import { PANEL_MM, PROCESSES, PROCESS_IDS, printChecks, sculptureShape, smallestModule, tileShape, type ProcessId } from "@/lib/print";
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
  const stand = useMemo(() => (model === "sil" ? standFor(result, strut / 100, moduleMm, print) : null), [model, result, strut, moduleMm, print]);
  const side = result ? result.n * moduleMm : 0, onePiece = !!result && bodiesOf(result) === 1;
  const size = model === "tile" ? TILE.dims.map((d) => (d * TILE.vox * moduleMm) / 5) : result ? (stand ? standSize(stand, side) : [side, side, side]) : null;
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
            <Note tone="warn">{t("這種製程要超過 20 mm 的模組才印得出來，請換一種製程或把支架加粗一點。")}</Note>
          ) : (
            smallest !== moduleMm && (
              <button type="button" id="smallestModule" className={wideButton} onClick={() => setModuleMm(model, smallest!)}>
                {t("改用印得出來的最小模組：{x} mm", { x: smallest! })}
              </button>
            )
          )}
        </div>
      )}
      {model === "sil" && result && (
        <div className="flex flex-col gap-1.5 border-t border-rule pt-2.5">
          <Labelled
            topic="加上底座"
            info={
              <>
                <p>{t("底座是一個中空的框，用幾根細柱從下面托住模型。柱子只立在三個方向本來就是深色的地方，所以不會蓋掉任何一格；只有幾條約半格寬的線會穿過 QR 外圍的留白。")}</p>
                <p>{t("框上的字標出站的位置：F 前方、S 側面、T 從正上方往下看。中間的開口要讓光從底下透上來，所以請放在燈箱或發光的桌面上。")}</p>
                <p>{t("STL 和 OBJ 會把底座和模型連成一體，一次印完。3MF 裡底座是獨立的零件，可以換顏色，也可以分開印再黏上。")}</p>
              </>
            }
          >
            <label className="flex cursor-pointer items-start gap-2 text-[12.5px] leading-snug pointer-coarse:min-h-10 pointer-coarse:items-center">
              <input type="checkbox" id="stand" className="accent-accent" disabled={!onePiece} checked={print.stand && onePiece} onChange={(e) => setPrint({ stand: e.target.checked })} />
              {t("加上底座")}
            </label>
          </Labelled>
          {!onePiece && <Note>{t("模型不是一件，底座托不住散開的格體。")}</Note>}
          {onePiece && print.stand && !stand && <Note tone="warn">{t("這個模型底下找不到三個能立柱子又不擋住 QR 的位置，沒有加上底座。")}</Note>}
          {stand && (
            <>
              <label className="flex cursor-pointer items-start gap-2 text-[12.5px] leading-snug pointer-coarse:min-h-10 pointer-coarse:items-center">
                <input type="checkbox" id="slot" className="accent-accent" checked={print.slot} onChange={(e) => setPrint({ slot: e.target.checked })} />
                {t("後方加一道插背光板的溝槽")}
              </label>
              {print.slot && (
                <>
                  <NumberField id="panelMm" label="背光板厚度" value={print.panelMm} range={PANEL_MM} step={0.5} onChange={(panelMm) => setPrint({ panelMm })} />
                  <Note>
                    {t("背光板至少要 {w} × {h} cm，才照得滿前方的 QR 和留白。它只照亮前方；上方和側面還要各自的背光。", {
                      w: (((result.n + 2 * QUIET) * moduleMm) / 10).toFixed(1),
                      h: ((((stand.panel![5] - stand.panel![2]) * stand.scale) / 10)).toFixed(1),
                    })}
                  </Note>
                </>
              )}
            </>
          )}
        </div>
      )}
    </Panel>
  );
}

/** a length in mm; what is typed counts as soon as it is within the range, and leaving the field shows what counts */
function NumberField(props: { id: string; label: string; value: number; range: readonly [number, number]; step: number; onChange(v: number): void }) {
  const [draft, setDraft] = useState(String(props.value)), [lo, hi] = props.range;
  useEffect(() => setDraft(String(props.value)), [props.value]);
  return (
    <Field label={props.label} htmlFor={props.id}>
      <div className="flex items-center gap-1.5">
        <input
          type="number"
          id={props.id}
          min={lo}
          max={hi}
          step={props.step}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            const v = +e.target.value;
            if (e.target.value && v >= lo && v <= hi) props.onChange(v);
          }}
          onBlur={() => setDraft(String(props.value))}
          className={`${inputClass} w-20 tabular-nums`}
        />
        <span className="text-[12.5px] text-muted">mm</span>
      </div>
    </Field>
  );
}
