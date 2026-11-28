import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { FaTimes, FaDownload, FaCheckCircle, FaExclamationTriangle, FaRedo } from "react-icons/fa";
import { saveBlob } from "../../api/client";
import { logPrint } from "../../utils/printReports";

// Preview-before-download for generated PDFs (receipt, invoice, statement).
// Nothing is saved until the user clicks "Download PDF".
//
//   const preview = useDocumentPreview();
//   preview.open({ title: "Receipt", kind: "RECEIPT_PDF", load: () => paymentsApi.receiptFile(tid, pid) });

const DocumentPreviewContext = createContext(null);
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2";

// PDF.js is only loaded the first time a preview opens.
let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist/legacy/build/pdf").then((pdfjs) => {
      // Served as-is from /public (copied by the prestart/prebuild scripts):
      // bundling the worker lets the build rewrite it into code that can't run.
      pdfjs.GlobalWorkerOptions.workerSrc = `${process.env.PUBLIC_URL || ""}/pdf.worker-${pdfjs.version}.min.js`;
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

function Pages({ blob, onRendered, onError }) {
  const holder = useRef(null);
  useEffect(() => {
    let cancelled = false;
    let pdf = null;
    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        pdf = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
        const el = holder.current;
        if (!el || cancelled) return;
        el.innerHTML = "";
        // Sharp on high-density screens without huge canvases.
        const scale = Math.min(window.devicePixelRatio || 1, 2) * 1.35;
        for (let n = 1; n <= pdf.numPages; n++) {
          const page = await pdf.getPage(n);
          if (cancelled) return;
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.className = "block h-auto w-full rounded-sm bg-white shadow-[0_6px_24px_rgba(0,0,0,0.18)]";
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `Page ${n} of ${pdf.numPages}`);
          const wrap = document.createElement("div");
          wrap.className = "mx-auto w-full max-w-[794px]";
          wrap.appendChild(canvas);
          el.appendChild(wrap);
          await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
        }
        if (!cancelled) onRendered(pdf.numPages);
      } catch (err) {
        if (!cancelled) onError(err);
      }
    })();
    return () => {
      cancelled = true;
      pdf?.destroy?.();
    };
  }, [blob, onRendered, onError]);
  return <div ref={holder} className="flex flex-col gap-5" />;
}

// Spreadsheet (CSV) preview: the exact rows that will be in the file.
function TablePreview({ headers, rows }) {
  if (!rows.length) {
    return <div className="mx-auto mt-10 max-w-sm rounded-2xl bg-white p-6 text-center text-sm font-medium text-site-muted">There are no rows to export.</div>;
  }
  return (
    <div className="mx-auto w-full max-w-[1100px] overflow-x-auto rounded-xl border border-site-border bg-white shadow-[0_6px_24px_rgba(0,0,0,0.08)]">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr>
            <th className="sticky top-0 bg-brand-700 px-3 py-2.5 text-xs font-semibold text-[#F3D9A0]">#</th>
            {headers.map((h) => (
              <th key={h} className="sticky top-0 whitespace-nowrap bg-brand-700 px-3 py-2.5 text-xs font-semibold text-white">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-[#F3ECDF] odd:bg-white even:bg-site-cream">
              <td className="px-3 py-2 text-xs text-site-muted">{i + 1}</td>
              {r.map((v, j) => {
                const text = typeof v === "number" ? v.toLocaleString("en-NG") : String(v ?? "");
                // Short values (amounts, dates, receipt numbers) stay on one line.
                const wrap = text.length > 28 ? "min-w-[180px] max-w-[340px] [overflow-wrap:anywhere]" : "whitespace-nowrap";
                return (
                  <td key={j} className={`px-3 py-2 align-top text-site-text ${wrap} ${typeof v === "number" ? "text-right tabular-nums" : ""}`}>
                    {text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// CSV with a byte-order mark so Excel reads ₦ and accented names correctly.
function toCsvBlob(headers, rows) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [headers, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  return new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" });
}

function PreviewModal({ request, onClose, onDownloaded }) {
  const [state, setState] = useState({ phase: "loading" }); // loading | ready | error
  const [file, setFile] = useState(null);
  const [pages, setPages] = useState(0);
  const downloadRef = useRef(null);
  const closeRef = useRef(null);

  const load = useCallback(() => {
    setState({ phase: "loading" });
    setFile(null);
    setPages(0);
    request
      .load()
      .then((f) => {
        setFile(f);
        if (f.table) {
          setState({ phase: "ready" });
          setTimeout(() => downloadRef.current?.focus(), 0);
        }
      })
      .catch((err) => setState({ phase: "error", message: err.message || "Couldn't prepare the document." }));
  }, [request]);

  useEffect(load, [load]);

  // Esc closes; keep the page behind from scrolling.
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const onRendered = useCallback((n) => {
    setPages(n);
    setState({ phase: "ready" });
    setTimeout(() => downloadRef.current?.focus(), 0);
  }, []);
  const onError = useCallback(() => setState({ phase: "error", message: "The document was made, but this device couldn't display the preview." }), []);

  const isTable = Boolean(file?.table);
  const filename = file?.filename || request.filename || `${request.title}.pdf`;
  const readyText = isTable
    ? `${filename} · ${file.table.rows.length} row${file.table.rows.length === 1 ? "" : "s"} · opens in Excel or Google Sheets`
    : `${filename} · A4 · ${pages} page${pages === 1 ? "" : "s"}`;

  function download() {
    if (!file) return;
    saveBlob(isTable ? toCsvBlob(file.table.headers, file.table.rows) : file.blob, filename);
    if (request.kind) logPrint(request.kind, filename);
    onDownloaded(filename);
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center bg-[#1A0606]/70 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="doc-preview-title"
        className="flex h-full w-full max-w-[920px] flex-col overflow-hidden bg-site-cream shadow-[0_30px_80px_rgba(0,0,0,0.35)] motion-safe:animate-[sheet-up_220ms_ease-out] sm:h-[92vh] sm:rounded-[22px]"
      >
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-site-border bg-white px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 id="doc-preview-title" className="m-0 truncate font-display text-lg font-bold text-site-text sm:text-xl">
              {request.title}
            </h2>
            <p className="m-0 truncate text-xs text-site-muted">
              {state.phase === "ready" ? readyText : "Preview — nothing is downloaded until you confirm"}
            </p>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close preview"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-site-muted transition hover:bg-[#F6E7BC] hover:text-brand-700 ${ring}`}
          >
            <FaTimes size={16} />
          </button>
        </div>

        {/* Pages */}
        <div className="relative flex-1 overflow-y-auto bg-[#E9E3D8] px-3 py-5 sm:px-8 sm:py-7">
          {state.phase === "error" ? (
            <div className="mx-auto mt-10 max-w-sm rounded-2xl bg-white p-6 text-center">
              <FaExclamationTriangle className="mx-auto text-[#8A1C1C]" size={26} aria-hidden="true" />
              <p className="m-0 mt-3 font-semibold text-site-text">{state.message}</p>
              <button onClick={load} className={`mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white ${ring}`}>
                <FaRedo size={12} aria-hidden="true" /> Try again
              </button>
            </div>
          ) : (
            <>
              {state.phase === "loading" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm font-medium text-site-muted" role="status">
                  <span className="h-9 w-9 rounded-full border-[3px] border-[#D9CFBD] border-t-brand-700 motion-safe:animate-spin" aria-hidden="true" />
                  Preparing your document…
                </div>
              )}
              {file && (isTable ? <TablePreview headers={file.table.headers} rows={file.table.rows} /> : <Pages blob={file.blob} onRendered={onRendered} onError={onError} />)}
            </>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-site-border bg-white px-4 py-3 sm:px-6">
          <button
            onClick={onClose}
            className={`min-h-[46px] rounded-xl border-[1.5px] border-[#D9CFBD] bg-white px-5 text-sm font-bold text-site-text transition hover:border-brand-300 ${ring}`}
          >
            Cancel
          </button>
          <button
            ref={downloadRef}
            onClick={download}
            disabled={state.phase !== "ready"}
            className={`inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(92,16,16,0.25)] transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50 ${ring}`}
          >
            <FaDownload size={13} aria-hidden="true" /> {isTable ? "Download CSV" : "Download PDF"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Toast({ message, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 4500);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-1/2 z-[70] flex max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-2xl bg-[#1F6B3A] px-4 py-3 text-sm font-semibold text-white shadow-[0_14px_36px_rgba(0,0,0,0.25)] motion-safe:animate-[sheet-up_220ms_ease-out]"
    >
      <FaCheckCircle size={18} aria-hidden="true" className="shrink-0" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{message}</span>
    </div>
  );
}

export function DocumentPreviewProvider({ children }) {
  const [request, setRequest] = useState(null);
  const [toast, setToast] = useState("");
  const open = useCallback((req) => setRequest({ ...req, key: Date.now() }), []);
  const close = useCallback(() => setRequest(null), []);
  const hideToast = useCallback(() => setToast(""), []);

  return (
    <DocumentPreviewContext.Provider value={{ open }}>
      {children}
      {request && (
        <PreviewModal
          key={request.key}
          request={request}
          onClose={close}
          onDownloaded={(name) => {
            setRequest(null);
            setToast(`Downloaded ${name}`);
          }}
        />
      )}
      {toast && <Toast message={toast} onDone={hideToast} />}
    </DocumentPreviewContext.Provider>
  );
}

export function useDocumentPreview() {
  const ctx = useContext(DocumentPreviewContext);
  if (!ctx) throw new Error("useDocumentPreview must be used inside DocumentPreviewProvider");
  return ctx;
}
