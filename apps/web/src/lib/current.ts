// Which saved design is open, so it can be updated in place. The store holds it for this tab; storage carries it to the
// next visit, always written together with the draft, so the two never belong to different designs.
import { useStudio } from "@/store";

const CURRENT = "tqr.current";

export const currentId = () => useStudio.getState().openDesign;
export const setCurrent = (openDesign: string | null) => useStudio.setState({ openDesign });

/** the open design as remembered with the draft */
export function restoreCurrent() {
  try {
    setCurrent(localStorage.getItem(CURRENT));
  } catch {
    /* storage unavailable */
  }
}

export function persistCurrent() {
  const id = currentId();
  try {
    if (id) localStorage.setItem(CURRENT, id);
    else localStorage.removeItem(CURRENT);
  } catch {
    /* storage unavailable */
  }
}
