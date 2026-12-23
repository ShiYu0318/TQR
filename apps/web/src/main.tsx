import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Notices } from "./components/Notices";
import { useStudio } from "./store";
import { scanNow } from "./lib/scan";
import * as scanner from "./three/Scanner";
import { openSharedHash } from "./lib/share";
import { reopen } from "./lib/actions";
import { keepDraft, restoreDraft } from "./lib/draft";
import { historyKeys, keepHistory } from "./lib/history";
import { startPwa } from "@/lib/pwa";
import "./index.css";

// browser tests drive the app through the store, scan the view and grab the frame the scanner reads
Object.assign(window, { __studio: useStudio, __scan: scanNow, __capture: () => scanner.captureScan?.() });

// the last draft comes back first, then a shared link replaces it; both before the first generation
restoreDraft();
await openSharedHash();
keepDraft();
keepHistory();
window.addEventListener("keydown", historyKeys);
startPwa();
// a link opened in a tab that already runs the app changes only the hash
window.addEventListener("hashchange", () => void openSharedHash().then((opened) => opened && reopen()));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <Notices />
    </ErrorBoundary>
  </StrictMode>,
);
