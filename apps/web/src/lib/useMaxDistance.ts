import { useStudio } from "@/store";
import { maxDistanceCm } from "@/three/geometry";

type State = ReturnType<typeof useStudio.getState>;

/** the far end of the distance slider for the model on screen, in cm */
export const maxDistance = (s: State) => (s.model === "sil" && s.result ? maxDistanceCm(s.result.n, s.moduleMm.sil) : 1000);
export const useMaxDistance = () => useStudio(maxDistance);
