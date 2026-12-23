import { useState } from "react";
import { useStudio } from "@/store";
import { SCENARIOS, SCENARIO_IDS, applyScenario } from "@/lib/scenarios";
import { useT } from "@/i18n";
import { Field, Note, inputClass } from "./Panel";

/** Start from a use: choosing one sets the kind of content of every direction and says what goes where. */
export function ScenarioPicker({ names }: { names: string[] }) {
  const content = useStudio((s) => (s.model === "tile" ? s.tile.design.content : s.design.content));
  const [id, setId] = useState(""), t = useT();
  const slots = SCENARIOS[id]?.slots.slice(0, names.length), fits = slots?.every((x, i) => content[i].type === x.type);
  return (
    <>
      <Field label="從情境開始" htmlFor="scenario" inline={false} info={<p>{t("依用途選好每個方向放什麼，再把內容填進去。已經填過的同類內容會保留，不滿意可以復原。")}</p>}>
        <select id="scenario" className={inputClass} value={fits ? id : ""} onChange={(e) => { if (e.target.value) applyScenario(e.target.value); setId(e.target.value); }}>
          <option value="">{t("自訂")}</option>
          {SCENARIO_IDS.map((x) => (
            <option key={x} value={x}>{t(SCENARIOS[x].name)}</option>
          ))}
        </select>
      </Field>
      {fits && <Note>{slots!.map((x, i) => t("{d}：{u}", { d: t(names[i]), u: t(x.what) })).join(t("；"))}</Note>}
    </>
  );
}
