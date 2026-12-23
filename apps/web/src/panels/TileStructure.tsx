import type { ReactNode } from "react";
import { useStudio } from "@/store";
import { Labelled, Note } from "@/components/Panel";
import { PITCH, TILE_DEMO, TILE_LIMITS } from "@/lib/tile";
import { useT } from "@/i18n";

function Slider({ id, label, info, value, shown, range, onChange }: { id: string; label: string; info: ReactNode; value: number; shown: string; range: readonly [number, number]; onChange(v: number): void }) {
  const t = useT();
  return (
    <>
      <div className="flex items-center justify-between gap-2.5">
        <Labelled topic={label} info={info}>
          <span className="font-mono text-[11.5px] tracking-widest text-muted uppercase">{t(label)}</span>
        </Labelled>
        <span className="font-mono text-[13px] tabular-nums">{shown}</span>
      </div>
      <input id={id} type="range" aria-label={t(label)} aria-valuetext={shown} min={range[0]} max={range[1]} value={value} onChange={(e) => onChange(+e.target.value)} className="w-full accent-accent" />
    </>
  );
}

/** the tile's geometry, inside the structure panel: both ranges stay where every direction still reads in simulation */
export function TileStructure() {
  const { height, border } = useStudio((s) => s.tile.design);
  const setTileDesign = useStudio((s) => s.setTileDesign);
  const t = useT();
  const pct = (h: number) => Math.round((100 * (h + 1)) / PITCH) + "%";
  return (
    <>
      <Labelled
        topic="結構"
        info={
          <>
            <p>{t("蛋格是一片平放的板子：每個 QR 模組是一個開口的格子，格子四面牆各帶一個方向的碼，格底帶俯視的碼，所以一片能放五個碼。")}</p>
            <p>{t("從正上方 15° 以內讀俯視的碼；站到北、東、南、西任一邊，往下斜 35° 到 55° 讀那一邊的碼。這是預設牆高的模擬結果，還沒有實際列印測試。")}</p>
          </>
        }
      >
        <Note>{t("一般用預設值就好。")}</Note>
      </Labelled>
      <Slider
        id="tileHeight"
        label="牆高"
        info={<p>{t("牆的高度，以模組邊長的百分比表示，預設 {p}。牆越高，四邊的碼在越陡的角度也讀得到，但俯視的碼要看得更正。", { p: pct(TILE_DEMO.height) })}</p>}
        value={height}
        shown={pct(height)}
        range={TILE_LIMITS.height}
        onChange={(v) => setTileDesign({ height: v })}
      />
      <Slider
        id="tileBorder"
        label="白邊（模組）"
        info={<p>{t("碼的四周留白的模組數，QR 規格至少要 4。放在深色桌面上時，寬一點比較好讀，但整片也會變大。")}</p>}
        value={border}
        shown={String(border)}
        range={TILE_LIMITS.border}
        onChange={(v) => setTileDesign({ border: v })}
      />
    </>
  );
}
