import type { ReactNode } from "react";
import { TILE_ANGLES, type CardData } from "@/lib/useCard";
import { t } from "@/i18n";

/** hidden on screen; printing shows the card alone, black on white, on one A4 page */
const CSS = `
#useCard { display: none; }
@page { size: A4 portrait; margin: 12mm; }
@media print {
  html, body { height: auto !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; background: #fff !important; color-scheme: light !important; }
  body > * { display: none !important; }
  body > #useCard { display: block !important; }
  #useCard { color: #111; font: 9.5pt/1.45 "IBM Plex Sans", "Noto Sans TC", system-ui, sans-serif; overflow-wrap: anywhere; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  #useCard h1, #useCard h2, #useCard th, #useCard b { font-weight: 700; }
  #useCard h1 { margin: 0; font-size: 18pt; line-height: 1.2; }
  #useCard h2 { margin: 4mm 0 1mm; font-size: 11pt; border-bottom: .3mm solid #999; }
  #useCard p, #useCard ul, #useCard dl, #useCard dd { margin: 0; }
  #useCard ul { padding-left: 4.5mm; list-style: disc; }
  #useCard header { display: flex; justify-content: space-between; gap: 6mm; }
  #useCard dl { display: grid; grid-template-columns: auto 1fr; gap: .5mm 4mm; margin-top: 2.5mm; }
  #useCard dt { color: #555; }
  #useCard .qr { flex: none; width: 40mm; text-align: center; font-size: 8pt; color: #111; }
  #useCard .qr img { display: block; width: 40mm; height: 40mm; image-rendering: pixelated; }
  #useCard .map { display: flex; justify-content: center; gap: 4mm; margin-top: 1.5mm; }
  #useCard svg { max-width: 100%; height: auto; }
  #useCard table { width: 100%; border-collapse: collapse; }
  #useCard th, #useCard td { padding: .8mm 2mm .8mm 0; border-bottom: .2mm solid #ccc; text-align: left; vertical-align: top; }
  #useCard th { white-space: nowrap; }
  #useCard td:nth-child(3) { width: 34%; }
  #useCard .no { display: inline-block; width: 4.6mm; border-radius: 50%; background: #111; color: #fff; text-align: center; font-weight: 600; }
  #useCard .note { margin-top: 3mm; padding: 2mm 3mm; border: .3mm solid #111; }
}`;

const NO = { textAnchor: "middle", dominantBaseline: "central", fontSize: 11, fontWeight: 600, fill: "#fff" } as const;
/** what a direction opens, short enough for the map; the table has it in full */
const short = (s: string | null) => {
  const c = Array.from((s ?? "").replace(/^https?:\/\//i, ""));
  return c.length > 28 ? c.slice(0, 27).join("") + "…" : c.join("");
};

/** a numbered place to stand, with what it reads under it */
function Place({ x, y, no, label }: { x: number; y: number; no: number; label?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={9} fill="#111" />
      <text x={x} y={y} {...NO}>{no}</text>
      {label && <text x={x} y={y + 19} textAnchor="middle" fontSize={8.5} fill="#333">{label}</text>}
    </g>
  );
}

function Line({ from, to }: { from: [number, number]; to: [number, number] }) {
  return <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke="#777" strokeDasharray="4 3" />;
}

/** from above, as a slicer shows the bed: x to the right, y away from you */
function SculptureMap({ d }: { d: CardData }) {
  const [top, front, side] = d.stands;
  return (
    <svg viewBox="0 0 400 210" width="400" role="img" aria-label={t("從上往下看的位置圖")}>
      <rect x={155} y={55} width={50} height={50} fill="#ddd" stroke="#111" />
      <Place x={180} y={80} no={1} />
      <text x={214} y={50} fontSize={8.5} fill="#333">{short(top.what)}</text>
      <rect x={145} y={22} width={70} height={6} fill="#fff" stroke="#111" />
      <text x={180} y={16} textAnchor="middle" fontSize={8.5}>{t("給 {n} 的背光", { n: 2 })}</text>
      <Line from={[180, 105]} to={[180, 166]} />
      <text x={186} y={138} fontSize={9}>{d.distance}</text>
      <Place x={180} y={175} no={2} label={short(front.what)} />
      {side.what && (
        <>
          <rect x={122} y={45} width={6} height={70} fill="#fff" stroke="#111" />
          <text x={116} y={82} textAnchor="end" fontSize={8.5}>{t("給 {n} 的背光", { n: 3 })}</text>
          <Line from={[205, 80]} to={[321, 80]} />
          <text x={262} y={74} textAnchor="middle" fontSize={9}>{d.distance}</text>
          <Place x={330} y={80} no={3} label={short(side.what)} />
        </>
      )}
      <path d="M20 190V160M20 190H50M17 164l3-5 3 5M46 187l5 3-5 3" fill="none" stroke="#555" />
      <text x={20} y={153} textAnchor="middle" fontSize={8.5} fill="#555">Y</text>
      <text x={59} y={193} textAnchor="middle" fontSize={8.5} fill="#555">X</text>
    </svg>
  );
}

function TileMap({ d }: { d: CardData }) {
  const [, n, e, s, w] = d.stands;
  return (
    <svg viewBox="0 0 400 210" width="400" role="img" aria-label={t("從上往下看的位置圖")}>
      <rect x={172} y={72} width={56} height={56} fill="#ddd" stroke="#111" />
      <Place x={200} y={100} no={1} />
      {[[200, 24, 200, 72], [309, 100, 228, 100], [200, 160, 200, 128], [91, 100, 172, 100]].map(([x, y, a, b], i) => <Line key={i} from={[x, y]} to={[a, b]} />)}
      <Place x={200} y={15} no={2} />
      <text x={214} y={18} fontSize={8.5} fill="#333">{short(n.what)}</text>
      <Place x={318} y={100} no={3} label={short(e.what)} />
      <Place x={200} y={169} no={4} label={short(s.what)} />
      <Place x={82} y={100} no={5} label={short(w.what)} />
      <path d="M20 190V160M20 190H50M17 164l3-5 3 5M46 187l5 3-5 3" fill="none" stroke="#555" />
      <text x={20} y={153} textAnchor="middle" fontSize={8.5} fill="#555">{t("Y（北）")}</text>
      <text x={56} y={193} fontSize={8.5} fill="#555">{t("X（東）")}</text>
    </svg>
  );
}

/** the tile from the side: where a phone may be for the top code and for one of the side codes */
function TileAngles() {
  const at = (deg: number, r: number) => [100 + r * Math.cos((deg * Math.PI) / 180), 150 - r * Math.sin((deg * Math.PI) / 180)].map((v) => v.toFixed(1)).join(" ");
  const wedge = (a: number, b: number, r: number) => `M100 150L${at(a, r)}A${r} ${r} 0 0 0 ${at(b, r)}Z`;
  const { from, to, top } = TILE_ANGLES;
  return (
    <svg viewBox="0 0 240 175" width="240" role="img" aria-label={t("從側面看的角度圖")}>
      <path d={wedge(90 - top, 90 + top, 118)} fill="#ddd" stroke="#111" />
      <path d={wedge(from, to, 118)} fill="#ddd" stroke="#111" />
      <rect x={76} y={150} width={48} height={6} fill="#111" />
      <path d="M10 156.5H210" stroke="#777" />
      <text x={100} y={22} textAnchor="middle" fontSize={9}>{t("俯視") + ` ±${top}°`}</text>
      <text x={190} y={58} fontSize={9}>{`${from}°–${to}°`}</text>
    </svg>
  );
}

const List = ({ items }: { items: string[] }) => <ul>{items.map((x) => <li key={x}>{x}</li>)}</ul>;
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2>{title}</h2>
    {children}
  </section>
);

/** One page to keep with the print. React escapes everything the visitor typed. */
export function UseCard({ d, link, qr }: { d: CardData; link: string | null; qr: string | null }) {
  return (
    <>
      <style>{CSS}</style>
      <header>
        <div>
          <h1>{d.name}</h1>
          <p>{t("列印與使用說明卡")}</p>
          <dl>
            {d.facts.map(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={k + "v"}>{v}</dd>])}
          </dl>
        </div>
        {link && (
          <a className="qr" href={link}>
            {qr && <img src={qr} alt="" />}
            {t(qr ? "掃描打開這個設計" : "打開這個設計")}
          </a>
        )}
      </header>
      <Section title={t("列印")}>
        <List items={d.print} />
      </Section>
      <Section title={t("站在哪裡看")}>
        <div className="map">
          {d.kind === "sil" ? <SculptureMap d={d} /> : <><TileMap d={d} /><TileAngles /></>}
        </div>
        <p>{t("從上往下看，和切片軟體裡的方向一樣。示意圖不照比例。")}</p>
        <table>
          <tbody>
            {d.stands.map((s, i) => (
              <tr key={s.name}>
                <td><span className="no">{i + 1}</span></td>
                <th scope="row">{t(s.name)}</th>
                <td>{s.where}{s.what && <><br />{t("距離 {x}", { x: d.distance })}</>}</td>
                <td>{s.what}{!s.ok && <><br /><b>{t("這個方向沒有通過檢查，可能讀不到。")}</b></>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title={t("使用")}>
        <List items={d.use} />
      </Section>
      <p className="note">{t("距離是依模型大小計算出來的，不是實際量測的結果。材料和製程是一般建議。正式使用前，請用自己的手機把每個方向都掃過一次。")}</p>
    </>
  );
}
