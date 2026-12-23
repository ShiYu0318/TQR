// Opens the browser's print dialog on the print-and-use card. The card sits next to the app in the page, hidden on
// screen, because phones print the page itself and not a frame inside it.
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { UseCard } from "@/components/UseCard";
import { qrSvg } from "./qr";
import { shareLink } from "./share";
import { cardData } from "./useCard";

let remove = () => {};

/** a link that opens on another device: not this computer's own preview, nor a file on it */
const reachable = () => /^https?:$/.test(location.protocol) && !/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname);

export async function printCard(name: string) {
  const d = cardData(name), link = reachable() ? await shareLink() : null, code = link && qrSvg(link);
  const qr = code ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(code.svg) : null;
  remove();
  const box = document.createElement("div"), root = createRoot(box), title = document.title;
  box.id = "useCard";
  document.body.append(box);
  flushSync(() => root.render(<UseCard d={d} link={link} qr={qr} />));
  document.title = d.name; // the suggested name when saving as PDF
  // some phones report the end of printing before they have read the page, so the card stays until the next touch
  const events = ["pointerdown", "keydown"] as const;
  remove = () => {
    events.forEach((e) => removeEventListener(e, remove, true));
    remove = () => {};
    document.title = title;
    root.unmount();
    box.remove();
  };
  events.forEach((e) => addEventListener(e, remove, true));
  await Promise.all([document.fonts?.ready, ...[...box.querySelectorAll("img")].map((i) => i.decode().catch(() => {}))]);
  window.print();
}
