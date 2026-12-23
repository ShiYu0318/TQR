// A sentence for the viewer, kept as its key and values instead of finished text, so a message already on screen follows
// a language switch.
import { t } from ".";

export interface Message {
  key: string;
  vars?: Record<string, string | number | Message>;
}

export const msg = (key: string, vars?: Message["vars"]): Message => ({ key, vars });

/** the message (or several, joined) in the current language; components call useT() so they re-render on a switch */
export function say(m: Message | Message[] | null): string {
  if (!m) return "";
  if (Array.isArray(m)) return m.map(say).join("");
  const vars = m.vars && Object.fromEntries(Object.entries(m.vars).map(([k, v]) => [k, typeof v === "object" ? say(v) : v]));
  return t(m.key, vars);
}

/** an error the viewer can act on */
export class UserError extends Error {
  constructor(readonly text: Message) {
    super(say(text));
  }
}
