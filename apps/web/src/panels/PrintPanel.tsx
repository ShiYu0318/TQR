import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useStudio } from "@/store";
import { bodiesOf, canCase, casingWall, standFor } from "@/lib/extras";
import { QUIET, standSize } from "@/lib/export/stand";
import { Field, Label, Labelled, Note, Panel, inputClass } from "@/components/Panel";
import { Term } from "@/components/Info";
import { CASING_MM, PANEL_MM, PROCESSES, PROCESS_IDS, printChecks, sculptureShape, smallestModule, tileShape, type ProcessId } from "@/lib/print";
import { contentBudget } from "@/lib/budget";
import { PRESETS, PRESET_IDS, applyPreset, isActive } from "@/lib/presets";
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
  const side = result ? result.n * moduleMm : 0, onePiece = !!result && bodiesOf(result) === 1, casing = model === "sil" ? casingWall(result, print) : 0, block = side + 2 * casing;
  const size = model === "tile" ? TILE.dims.map((d) => (d * TILE.vox * moduleMm) / 5) : result ? (stand ? standSize(stand, side) : [block, block, block]) : null;
  const checks = shape && size && printChecks(shape, process, moduleMm, size, casing);
  const smallest = shape && smallestModule(shape, process);
  return (
    <Panel id="print" title="列印" side="right">
      {model === "sil" && <Presets />}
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
          {!canCase(result) && (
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
              <Check id="stand" disabled={!onePiece} checked={print.stand && onePiece} onChange={(stand) => setPrint({ stand })}>
                {t("加上底座")}
              </Check>
            </Labelled>
          )}
          {!onePiece && !canCase(result) && <Note>{t("模型不是一件，底座托不住散開的格體。")}</Note>}
          {onePiece && print.stand && !stand && <Note tone="warn">{t("這個模型底下找不到三個能立柱子又不擋住 QR 的位置，沒有加上底座。")}</Note>}
          {stand && (
            <>
              <Check id="slot" checked={print.slot} onChange={(slot) => setPrint({ slot })}>
                {t("後方加一道插背光板的溝槽")}
              </Check>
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
          {canCase(result) && (
            <>
              <Labelled
                topic="包進透明外殼"
                info={
                  <>
                    <p>{t("散開的格體自己站不住。這會在 3MF 裡加上第二個零件：一整塊透明材料，裡面挖出每個格體的形狀，兩個零件互不重疊。")}</p>
                    <p>{t("需要能在同一件裡印透明和深色材料的機器，例如多材料的樹脂噴印。STL 和 OBJ 分不開零件，只會有格體。")}</p>
                    <p>{t("沒有模擬折射：光穿過外殼會偏折，邊角也可能變暗，斜著看時影像會移位。請先印小塊試試。")}</p>
                  </>
                }
              >
                <Check id="casing" checked={print.casing} onChange={(casing) => setPrint({ casing })}>
                  {t("包進透明外殼")}
                </Check>
              </Labelled>
              {casing > 0 && (
                <>
                  <NumberField id="casingMm" label="外殼壁厚" value={print.casingMm} range={CASING_MM} step={0.5} onChange={(casingMm) => setPrint({ casingMm })} />
                  <Note tone="warn">{t("只在 3MF 檔裡，需要透明加深色的多材料機器。畫面上的讀碼沒有算進外殼的折射。")}</Note>
                </>
              )}
            </>
          )}
        </div>
      )}
    </Panel>
  );
}

/** ready-made combinations for a use, each with the size and scanning distance it gives the current content */
function Presets() {
  const design = useStudio((s) => s.design);
  const moduleMm = useStudio((s) => s.moduleMm);
  const print = useStudio((s) => s.print);
  const busy = useStudio((s) => s.busy);
  return (
    <div className="flex flex-col gap-1.5 border-b border-rule pb-2.5">
      <Labelled
        topic="快速設定"
        info={
          <>
            <p>{t("一次設好尺寸、連接方式、支架、容錯預算和製程，內容不變。按鈕上的數字是邊長（不含底座）和掃描距離。")}</p>
            {PRESET_IDS.map((id) => (
              <Term key={id} name={t(PRESETS[id].name)}>
                {t(PRESETS[id].about)}
              </Term>
            ))}
            <Term name={t("為什麼沒有鑰匙圈")}>
              {t("縮到 3、4 公分，支架只剩約 0.3 mm，很難印。就算印出來，也要背光、從兩三公尺外用長焦鏡頭才掃得到，拿在手上掃不了。")}
            </Term>
          </>
        }
      >
        <Label>{t("快速設定")}</Label>
      </Labelled>
      <div className="grid grid-cols-3 gap-1.5" id="printPresets">
        {PRESET_IDS.map((id) => {
          const p = PRESETS[id], b = contentBudget({ ...design, ...p.design }, p.moduleMm);
          return (
            <button
              key={id}
              type="button"
              data-preset={id}
              disabled={busy}
              aria-pressed={isActive(id, { design, moduleMm, print })}
              onClick={() => applyPreset(id)}
              className="pointer-coarse:min-h-10 flex min-w-0 cursor-pointer flex-col items-center gap-0.5 rounded-md border border-rule bg-sunk px-1 py-1.5 text-[12.5px] text-ink hover:border-accent aria-pressed:border-accent aria-pressed:text-accent disabled:cursor-wait disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {t(p.name)}
              {b && b.needed !== null && (
                <span className="font-mono text-[10.5px] whitespace-nowrap text-muted tabular-nums">
                  {b.sizeCm.toFixed(1)} cm, {(b.distanceCm / 100).toFixed(1).replace(".0", "")} m
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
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

function Check(props: { id: string; checked: boolean; disabled?: boolean; onChange(v: boolean): void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[12.5px] leading-snug pointer-coarse:min-h-10">
      <input type="checkbox" id={props.id} className="accent-accent" disabled={props.disabled} checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      {props.children}
    </label>
  );
}
