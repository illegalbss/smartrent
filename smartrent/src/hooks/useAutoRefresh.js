import { useEffect, useRef } from "react";
import { hasUnsavedWork } from "../utils/unsavedWork";

// Re-runs `load` every `everyMs` while the page is on screen, and straight
// away when the app comes back to the foreground — so figures stay current
// without anyone pressing refresh. Skips a round while something is being
// typed or a pop-up is open.
export default function useAutoRefresh(load, everyMs = 60000) {
  const ref = useRef(load);
  ref.current = load;

  useEffect(() => {
    let last = Date.now();
    function run() {
      if (document.visibilityState !== "visible" || hasUnsavedWork()) return;
      last = Date.now();
      ref.current?.();
    }
    const timer = setInterval(run, everyMs);
    function onVisible() {
      // Coming back after a while: refresh at once.
      if (document.visibilityState === "visible" && Date.now() - last > 15000) run();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [everyMs]);
}
