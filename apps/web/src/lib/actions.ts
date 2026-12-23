import type { Result } from "@tqr/tri-core";
import { useStudio, type Design } from "@/store";
import { farDistanceCm } from "@/three/geometry";
import { ISO_AZIMUTH, ISO_ELEVATION, SIL_AZIMUTH } from "@/three/live";
import { UserError, msg, type Message } from "@/i18n/message";
import { estimateSeconds, LONG_SOLVE_S } from "./estimate";
import { prepare, solverError, type Prepared } from "./solve";
import { runSolver, stopSolver } from "./solverClient";
import { takePendingView } from "./share";
import { syncTile } from "./tileActions";

/** counts generations: a run whose number is no longer the latest must not touch the page */
let run = 0;

function tryPrepare(design: Design): Prepared | Message {
  try {
    return prepare(design);
  } catch (e) {
    return e instanceof UserError ? e.text : solverError(String((e as Error)?.message ?? e));
  }
}

/**
 * Run the solver (in a worker) on the current design, show the result and frame it: from the front at scanning distance,
 * or with `iso` from the isometric view that shows all three sides at once (a black silhouette shows nothing there, so
 * that look keeps the front, which reads). A run still going is replaced. With `ask`,
 * a design that would take long is not started; the page asks first.
 */
export async function generate({ iso = false, ask = false } = {}) {
  const id = ++run;
  stopSolver();
  const { design, setBusy } = useStudio.getState();
  const prepared = tryPrepare(design);
  if ("key" in prepared) return setBusy(false, prepared);
  if (ask && estimateSeconds(prepared.spec.version, design.method) >= LONG_SOLVE_S) {
    setBusy(false);
    return useStudio.setState({ ask: true });
  }
  setBusy(true);
  let failed: Message | null = null;
  try {
    const out = await runSolver(prepared.spec);
    if (id !== run) return;
    if (out.ok) showResult(out.result, prepared.links, design, iso);
    else failed = solverError(out.error);
  } catch {
    failed = msg("計算程式沒有回應或無法載入。請重新整理頁面後再試一次。");
  } finally {
    if (id === run) setBusy(false, failed);
  }
}

/** stop the run in progress and keep the model that was there before */
export function cancelGenerate(message: Message | null = null) {
  run++;
  stopSolver();
  useStudio.getState().setBusy(false, message);
}

/** after a shared design replaced the one on screen: generate it, and use the view it came with */
export function reopen() {
  const { model, requestView } = useStudio.getState();
  // the tile takes no time, so its view applies now; the sculpture is framed when its result arrives
  const view = model === "tile" ? takePendingView() : null;
  if (view) requestView(view.az, view.el, view.cm);
  void generate({ ask: true });
  syncTile();
}

/** Show a generated sculpture for `design` (the one on screen unless given) and frame it at scanning distance. */
export function showResult(result: Result, links: string[], design = useStudio.getState().design, iso = false) {
  const { look, model, moduleMm, requestView, resetFound, setResult } = useStudio.getState();
  setResult(result, links, design);
  resetFound("sil");
  if (model !== "sil") return;
  const v = takePendingView(); // a shared link can carry its own view
  const far = farDistanceCm(result.n, moduleMm.sil);
  if (v) requestView(v.az, v.el, v.cm);
  else if (iso && look.look !== "sil") requestView(ISO_AZIMUTH, ISO_ELEVATION, far);
  else requestView(SIL_AZIMUTH.front, 0, far);
}
