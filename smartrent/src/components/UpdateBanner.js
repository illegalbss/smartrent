import { useEffect, useState } from "react";
import { FaSyncAlt } from "react-icons/fa";
import { isUpdateAvailable, refreshApp } from "../utils/appUpdate";
import { hasUnsavedWork } from "../utils/unsavedWork";

const CHECK_EVERY_MS = 5 * 60 * 1000;

// Keeps the app on the newest version: updates itself when it's safe, and
// otherwise shows this bar. Checks on load,
// every few minutes, and whenever the app comes back to the foreground
// (e.g. reopening the installed app on a phone).
export default function UpdateBanner() {
  const [available, setAvailable] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // A new version installs itself straight away unless someone is in the
    // middle of typing or has a pop-up open; then the bar below offers it.
    async function check() {
      if (!(await isUpdateAvailable()) || cancelled) return;
      // Never reload twice in 10 minutes (avoids a loop if the old version is still being served).
      let recent = false;
      try {
        recent = Date.now() - Number(sessionStorage.getItem("rf_auto_update_at") || 0) < 600000;
      } catch {}
      if (!recent && !hasUnsavedWork()) {
        try {
          sessionStorage.setItem("rf_auto_update_at", String(Date.now()));
        } catch {}
        setRefreshing(true);
        refreshApp();
        return;
      }
      setAvailable(true);
    }
    function onVisible() {
      if (document.visibilityState === "visible") check();
    }

    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!available) return null;

  return (
    <div className="fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <div className="flex w-full max-w-md items-center gap-3 rounded-2xl bg-ink-900 px-4 py-3 text-white shadow-soft">
        <FaSyncAlt size={14} className="shrink-0 text-gold-400" />
        <p className="flex-1 text-sm">
          <span className="font-semibold">A new version of RentaFlow is ready.</span> Refresh to get the latest updates.
        </p>
        <button
          onClick={() => {
            setRefreshing(true);
            refreshApp();
          }}
          disabled={refreshing}
          className="shrink-0 rounded-lg bg-brand-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-60"
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>
    </div>
  );
}
