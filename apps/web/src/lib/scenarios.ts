// Ready-made choices of what each direction holds, for common uses. They pick the kinds of content and leave the fields
// to fill in; what was already typed for a kind stays. The sculpture uses the first three, the five-view tile all.
import { useStudio } from "@/store";

export interface Slot {
  type: string;
  /** what to put there (untranslated) */
  what: string;
  /** a choice inside the content type, such as the social network */
  preset?: Record<string, string>;
}

const web = (what: string): Slot => ({ type: "url", what });
const social = (site: string, what: string): Slot => ({ type: "social", what, preset: { site } });

export const SCENARIOS: Record<string, { name: string; slots: [Slot, Slot, Slot, Slot, Slot] }> = {
  card: { name: "個人名片", slots: [web("個人網站或作品集"), social("instagram", "Instagram 帳號"), { type: "email", what: "電子郵件" }, { type: "vcard", what: "聯絡人" }, { type: "tel", what: "電話" }] },
  event: { name: "活動與展覽", slots: [web("報名頁"), { type: "event", what: "加入行事曆" }, { type: "geo", what: "會場位置" }, web("議程"), social("instagram", "活動帳號")] },
  shop: { name: "店家與餐廳", slots: [web("菜單"), { type: "wifi", what: "店內 Wi-Fi" }, web("評論頁"), social("instagram", "店家帳號"), { type: "tel", what: "訂位電話" }] },
  stay: { name: "民宿與辦公室", slots: [{ type: "wifi", what: "訪客 Wi-Fi" }, web("使用說明"), { type: "tel", what: "聯絡電話" }, { type: "geo", what: "位置" }, web("附近推薦")] },
  code: { name: "開源專案", slots: [{ type: "github", what: "儲存庫" }, web("說明文件"), web("線上試用"), web("社群或討論區"), { type: "email", what: "聯絡信箱" }] },
  creator: { name: "創作者", slots: [social("youtube", "YouTube 頻道"), social("instagram", "Instagram 帳號"), social("tiktok", "TikTok 帳號"), web("贊助或商店"), { type: "email", what: "合作信箱" }] },
};
export const SCENARIO_IDS = Object.keys(SCENARIOS);

/** choose the kinds of content for the model on screen */
export function applyScenario(id: string) {
  const { slots } = SCENARIOS[id], s = useStudio.getState(), start = useStudio.getInitialState(), tile = s.model === "tile";
  const demo = (tile ? start.tile.design : start.design).content;
  if (!tile) s.setDesign({ mode: "3qr" });
  slots.slice(0, tile ? 5 : 3).forEach(({ type, preset }, i) => {
    if (tile) s.setTileContentType(i, type);
    else s.setContentType(i, type);
    const now = useStudio.getState(), c = (tile ? now.tile.design : now.design).content[i];
    // the example addresses every visit starts with are nobody's content
    const old = type === "url" && c.fields.url === demo[i].fields.url ? {} : c.fields, fields = { ...old, ...preset };
    if (tile) s.setTileDesign({ content: now.tile.design.content.map((x, k) => (k === i ? { type, fields } : x)) });
    else s.setContent(i, { type, fields });
  });
}
