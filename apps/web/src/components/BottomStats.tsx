import type { Certificate, ImageCheck } from "@tqr/tri-core";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { useStudio } from "@/store";
import { t, useT } from "@/i18n";
import { tileDistanceCm, tileSideMm, type TileData } from "@/lib/tile";
import { bodies } from "@/lib/onePiece";
import { useStale } from "@/lib/useStale";
import { FaultNote, Remedies, useFaults } from "./Remedies";
import { Term } from "./Info";
import { Labelled } from "./Panel";

const pct = (x: number) => (100 * x).toFixed(0) + "%";

function Pill({ tone, children }: { tone: "ok" | "warn" | "bad"; children: ReactNode }) {
  const c = tone === "ok" ? "text-accent" : tone === "warn" ? "text-warn" : "text-bad";
  return <span className={`inline-block rounded-full border border-current px-1.5 py-px font-mono text-[11px] whitespace-nowrap ${c}`}>{children}</span>;
}

/** how much of each block's error correction the view uses */
function Bars({ e }: { e: Certificate }) {
  return (
    <span className="inline-flex items-center gap-0.75">
      {e.blockErrors.map((b, j) => (
        <i key={j} title={t("區塊 {j}：{b}/{c}", { j: j + 1, b, c: e.cap[j] })} className="relative inline-block h-1.5 w-6.5 overflow-hidden rounded-[3px] bg-sunk">
          <b className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${Math.min(100, (100 * b) / e.cap[j])}%` }} />
        </i>
      ))}
    </span>
  );
}

const twoCards = "grid grid-cols-[minmax(0,.75fr)_minmax(0,1.25fr)] gap-3 max-[900px]:grid-cols-1";

/** four numbers, each with its meaning under it */
function Stats({ cells }: { cells: [value: string, label: string][] }) {
  return (
    <div className="grid auto-rows-fr grid-cols-2 gap-px overflow-hidden rounded-lg border border-rule bg-rule" id="stats">
      {cells.map(([v, l]) => (
        <div key={l} className="flex min-w-0 flex-col gap-0.5 bg-panel px-2.5 py-2">
          <b className="font-mono text-base font-medium tabular-nums">{v}</b>
          <span className="text-xs leading-snug text-muted">{l}</span>
        </div>
      ))}
    </div>
  );
}

/** Under the stage: the numbers of the current model and the checks it passes; for the tile, how to read it. */
export function BottomStats() {
  const model = useStudio((s) => s.model);
  const r = useStudio((s) => s.result);
  const spec = useStudio((s) => s.generatedWith);
  const moduleMm = useStudio((s) => s.moduleMm.sil);
  const stale = useStale();
  const { faults, version } = useFaults(r, spec);
  const parts = useMemo(() => (r ? bodies(r) : 0), [r]);
  useT();
  if (model === "tile") return <TileFacts />;
  if (!r || !spec)
    return (
      <section className="area-bottom" aria-label={t("數字資訊與檢查結果")} />
    );
  const names = [t("上方"), t("前方"), t("側面")];
  const qr = r.evals.filter((_, i) => r.kinds[i] === "qr") as Certificate[];
  const cells: [string, string][] = [
    ["v" + r.version, t("QR 版本（{n}×{n} 格，{cm} cm）", { n: r.n, cm: ((r.n * moduleMm) / 10).toFixed(1) })],
    [r.cubes.toLocaleString(), t("格體數") + (r.info?.bridges ? t("（橋接 {count}）", { count: r.info.bridges }) : "")],
    [(r.struts || 0).toLocaleString(), t("細支架段數")],
    [r.pieces.toLocaleString(), t("只算格體時的碎塊數（最大塊佔 {p}）", { p: pct(r.mainShare) })],
  ];
  let note = "";
  if (spec.method === "bridge" && r.pieces > 1)
    note = t("剩下的碎塊被定位圖案（或時序、校正圖案）的白色框封住。只用整顆格體、又不破壞這些圖案，數學上不可能連成一件；勾選「允許壓過」可以減少碎塊，或改用「格體橋接＋細支架」。");
  if (spec.method === "free") note = t("格體彼此不接觸，這種版本要嵌在透明材料裡（例如雙材質光固化、或雷射內雕水晶）。");
  if (spec.relaxed && spec.method.startsWith("bridge")) note += (note ? " " : "") + t("放寬模式會壓到時序／分隔／校正圖案，不在數學保證範圍內，請以旋轉解碼結果為準。");
  if (spec.mode === "2qr_logo" && ["strut", "free", "dust"].includes(spec.method) && !qr.every((e) => e.ok))
    note += (note ? " " : "") + t("Logo 的白色像素擋住了部分 QR 模組。橋接方法會改用少量 Logo 像素來補，通常能讓兩個 QR 都通過保證。");

  return (
    <section className={`area-bottom ${twoCards} transition-opacity ${stale ? "opacity-45" : ""}`} aria-label={t("數字資訊與檢查結果")}>
      <Stats cells={cells} />
      <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto rounded-lg border border-rule bg-panel px-3 py-2.5" id="verdictCard">
        <Labelled
          topic="檢查結果"
          info={
            <>
              <Term name={t("理想投影可解碼")}>
                {t("只看格體在正交投影下的剪影：功能圖案完全正確，每個區塊的錯誤也沒有超出糾錯上限。細支架的影子、相機的距離與透視、光線和列印品質都不在這項檢查裡，列印前請再實際掃描確認。")}
              </Term>
              <Term name={t("一體成形")}>{t("依格體的面接觸和細支架的連接實際數出來，不含列印強度。")}</Term>
              {note && <Term name={t("這個模型")}>{note}</Term>}
            </>
          }
        >
          <div className="font-mono text-[11.5px] tracking-widest text-muted uppercase">{t("檢查結果")}</div>
        </Labelled>
        <div className="flex flex-col gap-1 text-[13px]">
          <Remedies faults={faults} version={version} made={spec} struts={r.struts} />
          <Row name={t("一體成形")}>
            {parts === 1 ? <Pill tone="ok">{t("可以印成一件")}</Pill> : spec.method === "free" ? <Pill tone="warn">{t("不相連，需要透明材料包覆")}</Pill> : <Pill tone="warn">{t("{k} 塊分開", { k: parts })}</Pill>}
          </Row>
          {r.evals.map((e, i) => {
            if (r.kinds[i] === "qr") {
              const c = e as Certificate, fault = faults.find((f) => f.view === i);
              return (
                <Row key={i} name={`${names[i]} QR`}>
                  {c.ok ? <Pill tone="ok">{t("理想投影可解碼")}</Pill> : c.funcErrors ? <Pill tone="warn">{t("沒通過：圖案有 {count} 格不對", { count: c.funcErrors })}</Pill> : <Pill tone="bad">{t("超出糾錯能力")}</Pill>}
                  <span className="text-xs text-muted">{t("糾錯使用 {u}", { u: c.blockErrors.map((b, j) => `${b}/${c.cap[j]}`).join(t("、")) })}</span>
                  {c.logoBlocks?.some((x) => x) && <span className="text-xs text-muted">{t("Logo 用掉 {u}", { u: c.logoBlocks.join(t("、")) })}</span>}
                  <Bars e={c} />
                  {fault && <FaultNote fault={fault} cert={c} />}
                </Row>
              );
            }
            const c = e as ImageCheck;
            if (r.kinds[i] === "wall") return <Row key={i} name={t("側面牆")}>{c.missing ? <Pill tone="warn">{t("缺 {k} 格", { k: c.missing })}</Pill> : <Pill tone="ok">{t("完整實心")}</Pill>}</Row>;
            return (
              <Row key={i} name={t("側面 Logo")}>
                <Pill tone={c.missing ? "warn" : "ok"}>{c.missing ? t("缺 {k} 格", { k: c.missing }) : t("形狀完整")}</Pill>
                <span className="text-xs text-muted">{t("多出 {count} 格深色", { count: c.flips })}</span>
              </Row>
            );
          })}
          <Row name={t("計算時間")}>
            <span className="text-xs text-muted">{r.ms} ms</span>
          </Row>
        </div>
      </div>
    </section>
  );
}

const LAYER_MM = 0.2;

/** each filament's volume in cm3 at 5 mm modules (the boxes never overlap) */
function volumes(tile: TileData): [light: number, dark: number] {
  const of = (b: ArrayLike<number>) => {
    let v = 0;
    for (let i = 0; i < b.length; i += 6) v += (b[i + 3] - b[i]) * (b[i + 4] - b[i + 1]) * (b[i + 5] - b[i + 2]);
    return (v * tile.vox ** 3) / 1000;
  };
  return [of(tile.white), of(tile.black)];
}

/** what there is to know about the tile on screen: its size and material, and where to read each code from */
function TileFacts() {
  const mm = useStudio((s) => s.moduleMm.tile);
  const tile = useStudio((s) => s.tile.model);
  const stale = useStale();
  const t = useT();
  const [light, dark] = useMemo(() => volumes(tile), [tile]);
  const { n } = tile, side = tileSideMm(tile, mm), k = mm / 5, high = tile.dims[2] * tile.vox * k;
  const cells: [string, string][] = [
    ["v" + (n - 17) / 4, t("QR 版本（{n}×{n} 格），五個碼相同", { n })],
    [`${(side / 10).toFixed(1)} cm`, t("含白邊的邊長（一格 {mm} mm）", { mm })],
    [`${high.toFixed(1)} mm`, t("厚度，層高 {h} mm 時約 {k} 層", { h: LAYER_MM, k: Math.ceil(high / LAYER_MM - 1e-9) })],
    [`${(light * k ** 3).toFixed(0)} + ${(dark * k ** 3).toFixed(0)} cm³`, t("淺色＋深色線材的實心體積（估算）")],
  ];
  return (
    <section className={`area-bottom ${twoCards} transition-opacity ${stale ? "opacity-45" : ""}`} aria-label={t("數字資訊")}>
      <Stats cells={cells} />
      <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto rounded-lg border border-rule bg-panel px-3 py-2.5">
        <div className="font-mono text-[11.5px] tracking-widest text-muted uppercase">{t("怎麼讀")}</div>
        <div className="flex flex-col gap-1 text-[13px]">
          <Row name={t("上方的碼")}>{t("平放在桌上，從正上方 15° 以內看。")}</Row>
          <Row name={t("四邊的碼")}>{t("站到北、東、南、西其中一邊，往下斜 35° 到 55° 看。")}</Row>
          <Row name={t("閱讀距離")}>{t("約 {cm} cm，不需要背光。", { cm: tileDistanceCm(side) })}</Row>
          <p className="m-0 text-xs leading-snug text-muted">{t("角度是模擬結果，還沒有實際列印測試。")}</p>
        </div>
      </div>
    </section>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <b className="min-w-[4.8em] font-semibold">{name}</b>
      {children}
    </div>
  );
}
