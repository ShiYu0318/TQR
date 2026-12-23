import { useEffect } from "react";
import { Header } from "@/components/Header";
import { LeftSidebar, RightSidebar } from "@/components/Sidebars";
import { StageView } from "@/stage/StageView";
import { BottomStats } from "@/components/BottomStats";
import { SIL_AZIMUTH } from "@/three/live";
import { farDistanceCm } from "@/three/geometry";
import { generate } from "@/lib/actions";
import { syncTile } from "@/lib/tileActions";
import { tileDistanceCm, tileSideMm } from "@/lib/tile";
import { takePendingView } from "@/lib/share";
import { useStudio } from "@/store";

// Layout: header on top, settings left and right of the 3D stage,
// numbers and checks under it.
export function App() {
  useEffect(() => {
    void generate({ ask: true });
    syncTile();
  }, []);
  // each model opens on its own view: the sculpture from the front at scanning distance, the tile from the north
  const model = useStudio((s) => s.model);
  useEffect(() => {
    const s = useStudio.getState();
    s.setCamera({ spin: null });
    const shared = model === "tile" ? takePendingView() : null;
    if (shared) s.requestView(shared.az, shared.el, shared.cm);
    else if (model === "tile") s.requestView(0, 40, tileDistanceCm(tileSideMm(s.tile.model, s.moduleMm.tile)));
    else if (s.result) s.requestView(SIL_AZIMUTH.front, 0, farDistanceCm(s.result.n, s.moduleMm.sil));
  }, [model]);
  return (
    <div className="app">
      <Header />
      <LeftSidebar />
      <StageView />
      <RightSidebar />
      <BottomStats />
    </div>
  );
}
