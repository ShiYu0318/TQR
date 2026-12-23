// Undo and redo of the settings. The store never changes an object in place, so a step is just the old references.
import { create } from "zustand";
import { useStudio } from "@/store";

type State = ReturnType<typeof useStudio.getState>;
type Step = Pick<State, "design" | "look" | "moduleMm" | "print"> & { tile: State["tile"]["design"] };

const take = (s: State): Step => ({ design: s.design, look: s.look, moduleMm: s.moduleMm, print: s.print, tile: s.tile.design });
const same = (a: Step, b: Step) => (Object.keys(a) as (keyof Step)[]).every((k) => a[k] === b[k]);

/** changes closer together than this are one step: a word typed, a slider dragged */
export const GROUP_MS = 600;
const MAX = 100;

interface History {
  past: Step[];
  future: Step[];
}
export const useHistory = create<History>()(() => ({ past: [], future: [] }));

let travelling = false;

function travel(from: "past" | "future") {
  const h = useHistory.getState(), list = h[from], to = list[list.length - 1];
  if (!to) return;
  const now = take(useStudio.getState()), rest = list.slice(0, -1);
  useHistory.setState(from === "past" ? { past: rest, future: [...h.future, now] } : { future: rest, past: [...h.past, now] });
  travelling = true;
  const { tile, ...settings } = to;
  useStudio.setState((s) => ({ ...settings, tile: { ...s.tile, design: tile } }));
  travelling = false;
}
export const undo = () => travel("past");
export const redo = () => travel("future");

/** remember every change from here on; returns a stop function */
export function keepHistory(): () => void {
  let last = 0;
  useHistory.setState({ past: [], future: [] });
  return useStudio.subscribe((s, before) => {
    // another saved design was opened: its settings must not be undone into the previous design's
    if (s.openDesign !== before.openDesign && s.design !== before.design) return useHistory.setState({ past: [], future: [] });
    if (travelling) return void (last = 0);
    const old = take(before);
    if (same(old, take(s))) return;
    const now = Date.now(), joins = now - last < GROUP_MS && useHistory.getState().past.length > 0;
    last = now;
    useHistory.setState((h) => ({ past: joins ? h.past : [...h.past, old].slice(-MAX), future: [] }));
  });
}

/** Ctrl/Cmd+Z and Shift+Z or Ctrl+Y; while typing, the field's own undo keeps the keys */
export function historyKeys(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const el = e.target as HTMLElement | null, key = e.key.toLowerCase();
  if (el?.closest?.("textarea, [contenteditable], input:not([type=range]):not([type=checkbox]):not([type=color])")) return;
  if (key !== "z" && !(key === "y" && e.ctrlKey)) return;
  e.preventDefault();
  if (key === "y" || e.shiftKey) redo();
  else undo();
}
