/// <reference types="vite-plugin-pwa/vanillajs" />
// The site's service worker. A new version waits until the viewer accepts it: taking over silently would delete the old
// version's files, and open tabs still load some of them later (mesh export, workers). The single-file demo has no
// service worker and swaps this module for pwa.single.ts (vite.config.ts).
import { registerSW } from "virtual:pwa-register";
import { useStudio } from "@/store";

const CHECK_MS = 60 * 60 * 1000;

export function startPwa() {
  const announce = (update: () => void) => useStudio.setState({ update });
  const activate = registerSW({
    immediate: true,
    onNeedRefresh: () =>
      announce(() => {
        // reload once the new version is in control (the helper does so itself only in tabs that started under one)
        navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
        void activate();
      }),
    // a tab can stay open for days without a navigation, which is when browsers look for updates
    onRegisteredSW: (_url, registration) => {
      if (registration) setInterval(() => void registration.update().catch(() => {}), CHECK_MS);
    },
  });
  // without a service worker in control, a deploy removes files this tab may still ask for
  window.addEventListener("vite:preloadError", () => {
    if (!useStudio.getState().update) announce(() => location.reload());
  });
}
