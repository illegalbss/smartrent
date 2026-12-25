// On phones, tables marked "stack-sm" show each row as a card (see index.css).
// Each cell needs its column name to show beside the value, so this copies the
// table's header text into a data-label on every cell, and keeps doing so as
// pages render new rows.
function labelTable(table) {
  const heads = Array.from(table.querySelectorAll("thead th")).map((th) => th.textContent.trim());
  if (!heads.length) return;
  table.querySelectorAll("tbody tr").forEach((tr) => {
    let col = 0;
    Array.from(tr.children).forEach((td) => {
      const label = heads[col] || "";
      if (td.getAttribute("data-label") !== label) td.setAttribute("data-label", label);
      col += Number(td.getAttribute("colspan")) || 1;
    });
  });
}

let queued = false;
function labelAll() {
  queued = false;
  document.querySelectorAll("table.stack-sm").forEach(labelTable);
}

export function startTableLabels() {
  if (typeof window === "undefined" || !window.MutationObserver) return;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(labelAll);
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  labelAll();
}
