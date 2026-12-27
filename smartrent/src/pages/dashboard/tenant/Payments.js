import { useEffect, useState } from "react";
import { FaFileDownload, FaMoneyBillWave, FaPrint, FaReceipt } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import PageHero, { heroButton } from "../../../components/dashboard/PageHero";
import { Badge, EmptyState, formatDate, formatNaira, formatNairaCompact } from "../../../components/dashboard/UiKit";
import { TENANT_NAV } from "../../../config/navigation";
import { paymentsApi } from "../../../api/payments";
import { useDocumentPreview } from "../../../components/documents/DocumentPreview";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

const STATUS = { PAID: { tone: "green", label: "Paid" }, PARTIAL: { tone: "amber", label: "Part-paid" }, OWING: { tone: "red", label: "Owing" } };
const METHODS = ["Cash", "Transfer", "POS"];
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500";

// Notes are saved as "Method: Cash · Old record · remark".
function methodOf(p) {
  if (p.source === "PAYSTACK") return "Paystack";
  const m = /^Method:\s*([^·]+)/.exec(p.notes || "");
  if (m) return m[1].trim();
  const plain = (p.notes || "").trim();
  return METHODS.find((x) => x.toLowerCase() === plain.toLowerCase()) || "Recorded by landlord";
}
function remarkOf(p) {
  return (p.notes || "")
    .split("·")
    .map((s) => s.trim())
    .filter((s) => s && !/^Method:/.test(s) && s !== "Old record" && !METHODS.some((x) => x.toLowerCase() === s.toLowerCase()))
    .join(" · ");
}

export default function TenantPayments() {
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState("");
  const preview = useDocumentPreview();

  function load() {
    paymentsApi
      .own()
      .then((res) => setPayments(res.data))
      .catch((err) => setError(err.message));
  }
  useEffect(load, []);
  useAutoRefresh(load);

  const list = payments || [];
  const paid = list.filter((p) => p.status !== "OWING").reduce((n, p) => n + Number(p.amount), 0);
  const last = list[0];

  return (
    <DashboardShell navItems={TENANT_NAV} hideHeading title="Payments" subtitle="Your rent payments and receipts">
      <PageHero
        icon={FaReceipt}
        eyebrow="Your receipts"
        title="Payment history"
        subtitle="Every rent payment your landlord has recorded for you"
        stats={[
          { label: "Total paid", value: formatNairaCompact(paid) },
          { label: "Payments", value: list.length },
          { label: "Last paid", value: last ? new Date(last.datePaid).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "—" },
        ]}
        action={
          list.length > 0 && (
            <button
              type="button"
              onClick={() => preview.open({ title: "My rent statement", kind: "STATEMENT_PDF", load: () => paymentsApi.ownStatementFile() })}
              className={heroButton}
            >
              <FaPrint size={13} aria-hidden="true" /> My statement
            </button>
          )
        }
      />

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}
      {!payments && !error && <p className="text-sm text-site-muted">Loading payments…</p>}

      {payments && payments.length === 0 && (
        <EmptyState icon={FaMoneyBillWave} title="No payments recorded yet" body="Payments recorded by your landlord or secretary will appear here." />
      )}

      {list.length > 0 && (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 lg:grid-cols-2">
          {list.map((p, i) => {
            const s = STATUS[p.status] || { tone: "ink", label: p.status };
            const remark = remarkOf(p);
            return (
              <li
                key={p.id}
                className="anim-rise overflow-hidden rounded-[18px] border border-[#EFE6D6] bg-white"
                style={{ "--d": `${Math.min(i, 8) * 50}ms` }}
              >
                <div className="flex items-start gap-3 p-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F6E7BC] text-brand-700">
                    <FaReceipt size={16} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-display text-xl font-bold leading-tight text-site-text">{formatNaira(p.amount)}</div>
                      <Badge tone={s.tone}>{s.label}</Badge>
                    </div>
                    <div className="mt-0.5 text-[13px] text-site-muted">
                      Paid {formatDate(p.datePaid)} · {methodOf(p)}
                    </div>
                    {p.coverageStart && (
                      <div className="mt-2 inline-flex rounded-full bg-site-cream px-2.5 py-0.5 text-xs font-semibold text-ink-600">
                        Covers {formatDate(p.coverageStart)} – {formatDate(p.coverageEnd)}
                      </div>
                    )}
                    {remark && <p className="m-0 mt-2 text-xs text-ink-500">{remark}</p>}
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-[#F3ECDF] bg-site-cream/50 px-4 py-2">
                  <span className="font-mono text-[11px] text-ink-400">#{p.id.slice(-8).toUpperCase()}</span>
                  <button
                    type="button"
                    onClick={() =>
                      preview.open({ title: `Receipt #${p.id.slice(-8).toUpperCase()}`, kind: "RECEIPT_PDF", load: () => paymentsApi.ownReceiptFile(p.id) })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-brand-700 hover:bg-white ${ring}`}
                  >
                    <FaFileDownload size={12} aria-hidden="true" /> Receipt
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardShell>
  );
}
