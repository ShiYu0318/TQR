import { useMemo, useState } from "react";
import type { Level } from "@tqr/tri-core";
import { useStudio } from "@/store";
import { Field, Labelled, Note, Panel, inputClass } from "@/components/Panel";
import { ScenarioPicker } from "@/components/ScenarioPicker";
import { CONTENT_TYPES, encodeContent, payloadPreview } from "@/lib/content";
import { TILE_LIMITS, TILE_VIEWS, TILE_VIEW_NAMES, type TileDesign } from "@/lib/tile";
import { tileBudget } from "@/lib/tileSolve";
import { TILE_TOP_AZIMUTH } from "@/three/live";
import { ContentField, LEVELS } from "./ContentPanel";
import { useT } from "@/i18n";

/** where each view is read from, in the order of TILE_VIEWS */
const ANGLES: [azimuth: number, elevation: number][] = [[TILE_TOP_AZIMUTH, 90], [0, 40], [90, 40], [180, 40], [270, 40]];

/** what the contents cost, before generating */
function BudgetLine({ design }: { design: TileDesign }) {
  const mm = useStudio((s) => s.moduleMm.tile), t = useT();
  const b = useMemo(() => tileBudget(design, mm), [design, mm]);
  if (!b) return null;
  if (b.version === null) return <Note tone="bad">{t("{view}的內容有 {b} 位元組，超過 QQR 能用的最高版本 {v}。", { view: t(TILE_VIEW_NAMES[b.longest.view]), b: b.longest.bytes, v: TILE_LIMITS.version })}</Note>;
  return (
    <Labelled topic="內容用量" info={<p>{t("五個碼的大小相同，由最長的內容決定：內容越長，QR 版本越高，整片越大。距離是依模型大小的估算。")}</p>}>
      <span id="tileBudget" className="text-xs leading-snug text-muted tabular-nums">
        {t("版本 {v}，邊長 {cm} cm，約 {d} cm 外掃描", { v: b.version, cm: b.sizeCm.toFixed(1), d: b.distanceCm })}
      </span>
    </Labelled>
  );
}

const TILE_NAMES = TILE_VIEWS.map((v) => TILE_VIEW_NAMES[v]);

/** QQR content: five views, each with any content type; choosing one also turns the camera to its side. */
export function TileContentPanel() {
  const design = useStudio((s) => s.tile.design);
  const setTileDesign = useStudio((s) => s.setTileDesign);
  const setType = useStudio((s) => s.setTileContentType);
  const setCamera = useStudio((s) => s.setCamera);
  const requestView = useStudio((s) => s.requestView);
  const [edit, setEdit] = useState(0);
  const t = useT();
  const c = design.content[edit], def = CONTENT_TYPES[c.type];
  const setField = (key: string, value: string | boolean) =>
    setTileDesign({ content: design.content.map((x, i) => (i === edit ? { type: x.type, fields: { ...x.fields, [key]: value } } : x)) });
  return (
    <Panel id="content" title="內容" side="left">
      <ScenarioPicker names={TILE_NAMES} />
      <div className="flex flex-col gap-1">
        <Labelled topic="各方向的內容" info={<p>{t("點一下編輯那個方向，畫面也會轉過去。")}</p>}>
          <span className="text-[12.5px] text-muted">{t("各方向的內容")}</span>
        </Labelled>
        <div className="flex flex-col gap-0.75" role="group" aria-label={t("各方向的內容")} id="tileViewList">
          {TILE_VIEWS.map((v, i) => {
            const content = design.content[i];
            return (
              <button
                key={v}
                type="button"
                aria-pressed={i === edit}
                onClick={() => {
                  setEdit(i);
                  setCamera({ spin: null });
                  requestView(...ANGLES[i], useStudio.getState().camera.distanceCm);
                }}
                className="vrow grid cursor-pointer grid-cols-[2.4em_auto_minmax(0,1fr)] items-baseline gap-2 rounded-md border border-rule bg-sunk px-2 py-1 text-left text-[12.5px] text-muted aria-pressed:border-accent aria-pressed:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <b className="font-semibold text-ink">{t(TILE_VIEW_NAMES[v])}</b>
                <span className="whitespace-nowrap text-accent">{t(CONTENT_TYPES[content.type].label)}</span>
                <span className="truncate font-mono text-[11.5px]">{payloadPreview(encodeContent(content.type, content.fields))}</span>
              </button>
            );
          })}
        </div>
      </div>
      <Field
        label="內容類型"
        htmlFor="ctype"
        info={
          <>
            <p>{t("選擇這個方向要放什麼。手機掃到後會照類型處理，例如網址會打開網頁，Wi‑Fi 會提示連線。")}</p>
            {def.note && <p>{t(def.note)}</p>}
          </>
        }
      >
        <select id="ctype" className={inputClass} value={c.type} onChange={(e) => setType(edit, e.target.value)}>
          {Object.entries(CONTENT_TYPES).map(([k, d]) => (
            <option key={k} value={k}>{t(d.label)}</option>
          ))}
        </select>
      </Field>
      <div id="cfields" className={`grid gap-x-2 gap-y-1.5 ${def.fields.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
        {def.fields.map((fd) => (
          <ContentField key={edit + c.type + fd.key} def={fd} value={c.fields[fd.key]} onChange={(v) => setField(fd.key, v)} />
        ))}
      </div>
      <BudgetLine design={design} />
      <Field
        label="容錯率"
        htmlFor="ecLevel"
        inline={false}
        info={<p>{t("L、M、Q、H 代表 QR 碼能修復多少損壞（約 7%、15%、25%、30%）。等級越低，整片越小；牆頂和接縫會用掉一點容錯，所以建議用 H。")}</p>}
      >
        <select id="ecLevel" className={inputClass} value={design.level} onChange={(e) => setTileDesign({ level: e.target.value as Level })}>
          {LEVELS.map(([v, l]) => (
            <option key={v} value={v}>{t(l)}</option>
          ))}
        </select>
      </Field>
      <Field label="QR 版本" htmlFor="version" inline={false}>
        <select id="version" className={inputClass} value={design.version} onChange={(e) => setTileDesign({ version: +e.target.value })}>
          <option value={0}>{t("自動（能放下內容的最小版本）")}</option>
          {Array.from({ length: TILE_LIMITS.version }, (_, i) => i + 1).map((v) => (
            <option key={v} value={v}>{t("版本 {v}（{n}×{n} 格）", { v, n: 17 + 4 * v })}</option>
          ))}
        </select>
      </Field>
    </Panel>
  );
}
