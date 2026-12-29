// Tracks whether the person is part-way through typing in a form, so the app
// never reloads itself (for an update) or refreshes figures under them.
// Typing in a form marks it; sending the form (or the form closing) clears it.
let started = false;

export function startUnsavedTracking() {
  if (started || typeof document === "undefined") return;
  started = true;
  document.addEventListener(
    "input",
    (e) => {
      const el = e.target;
      if (!(el instanceof HTMLElement)) return;
      if (el.closest("[data-no-dirty]")) return; // e.g. search boxes
      if (el.getAttribute("type") === "search") return;
      // Only real forms count. Filters, drop-downs and search boxes outside a
      // form lose nothing on a reload, so they must not hold back an update.
      const form = el.closest("form");
      if (form) form.setAttribute("data-dirty", "1");
      else if (el.tagName === "TEXTAREA") el.setAttribute("data-dirty", el.value ? "1" : "");
    },
    true
  );
  document.addEventListener(
    "submit",
    (e) => {
      const form = e.target;
      if (form instanceof HTMLElement) {
        form.removeAttribute("data-dirty");
        form.querySelectorAll("[data-dirty]").forEach((n) => n.removeAttribute("data-dirty"));
      }
    },
    true
  );
}

// True when something typed hasn't been sent yet, or a pop-up is open.
export function hasUnsavedWork() {
  if (typeof document === "undefined") return false;
  if (document.querySelector("[data-dirty]:not([data-dirty=\"\"])")) return true;
  if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return true;
  const a = document.activeElement;
  if (!a || a.closest?.("[data-no-dirty]")) return false;
  const typing = a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !["search", "checkbox", "radio", "month", "date"].includes(a.type));
  return !!(typing && a.value && (a.closest("form") || a.tagName === "TEXTAREA"));
}
