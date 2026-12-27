import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaCommentDots, FaComments, FaReply, FaTrash, FaUser, FaChevronRight } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { EmptyState, formatDate } from "../../../components/dashboard/UiKit";
import PageHero from "../../../components/dashboard/PageHero";
import Modal from "../../../components/Modal";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { STAFF_NAV } from "../../../config/navigation";
import { complaintsApi } from "../../../api/complaints";
import { unitName } from "../../../utils/unitName";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

export default function Complaints() {
  const [complaints, setComplaints] = useState(null);
  const [error, setError] = useState("");
  const [respondTarget, setRespondTarget] = useState(null);
  const [responseText, setResponseText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [filter, setFilter] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  function load() {
    complaintsApi
      .listForStaff(filter)
      .then((res) => setComplaints(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, [filter]);
  useAutoRefresh(load);

  const list = complaints || [];
  const openCount = list.filter((c) => c.status === "OPEN").length;
  const paymentReports = list.filter((c) => c.category === "Payment report" && c.status === "OPEN").length;

  async function handleRespond(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await complaintsApi.respond(respondTarget.id, responseText);
      setRespondTarget(null);
      setResponseText("");
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await complaintsApi.remove(target.id);
      setComplaints((list) => list?.filter((c) => c.id !== target.id) || list);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <DashboardShell navItems={STAFF_NAV} hideHeading title="Messages" subtitle="Messages and complaints from tenants">
      <PageHero
        icon={FaComments}
        eyebrow="From your tenants"
        title="Messages"
        subtitle="Complaints, questions and payment reports from tenants"
        stats={[
          { label: filter ? "Showing" : "All messages", value: list.length },
          { label: "Waiting for reply", value: openCount },
          { label: "Payment reports", value: paymentReports },
        ]}
      />

      <div className="mb-4 flex flex-wrap gap-1.5 rounded-2xl border border-[#EFE6D6] bg-white p-1.5" role="group" aria-label="Filter messages">
        {[
          { value: "", label: "All" },
          { value: "OPEN", label: "Waiting for reply" },
          { value: "RESOLVED", label: "Answered" },
        ].map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            aria-pressed={filter === f.value}
            className={`rounded-xl px-3.5 py-2 text-[13px] font-bold transition ${filter === f.value ? "bg-brand-700 text-white" : "text-ink-500 hover:bg-[#FBF5EA] hover:text-brand-700"}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}
      {!complaints && !error && <p className="text-sm text-site-muted">Loading messages…</p>}

      {complaints && complaints.length === 0 && (
        <EmptyState icon={FaCommentDots} title="No messages here" body="Messages, complaints and payment reports from tenants will appear here." />
      )}

      {list.length > 0 && (
        <ul className="m-0 list-none space-y-3 p-0">
          {list.map((c, i) => {
            const open = c.status === "OPEN";
            const room = c.tenant.room;
            return (
              <li key={c.id} className="anim-rise rounded-[18px] border border-[#EFE6D6] bg-white p-4 sm:p-5" style={{ "--d": `${Math.min(i, 8) * 40}ms` }}>
                {/* Property and room first, then the person */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-site-muted">
                    {room ? `${room.property.name} · ${unitName(room.roomNumber, room.unitType === "COMMERCIAL")}` : "No room assigned"}
                  </span>
                  <span className="ml-auto text-xs text-site-muted">{formatDate(c.createdAt)}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Link to={`/dashboard/staff/tenants/${c.tenant.id || c.tenantId}`} className="group inline-flex items-center gap-1.5 font-display text-lg font-bold text-site-text hover:text-brand-700">
                    {c.tenant.name}
                    <FaChevronRight size={10} className="text-brand-700 transition group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                  {c.category && <span className="rounded-full bg-[#F6E7BC] px-2.5 py-0.5 text-[11px] font-bold text-brand-700">{c.category}</span>}
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${open ? "bg-[#FFF1CC] text-[#6B4E00]" : "bg-[#E3F2E7] text-[#1F6B3A]"}`}>
                    {open ? "Waiting for reply" : "Answered"}
                  </span>
                </div>

                {/* Tenant's message */}
                <div className="mt-3 flex items-end gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F6E7BC] text-brand-700">
                    <FaUser size={10} aria-hidden="true" />
                  </span>
                  <div className="max-w-[88%] rounded-2xl rounded-bl-md bg-site-cream px-4 py-2.5 text-sm text-site-text">
                    <p className="m-0 whitespace-pre-line">{c.message}</p>
                  </div>
                </div>
                {/* Your reply */}
                {c.response && (
                  <div className="mt-2.5 flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-br-md bg-brand-700 px-4 py-2.5 text-sm text-white">
                      <div className="text-[11px] font-bold text-gold-300">Your reply{c.respondedAt ? ` · ${formatDate(c.respondedAt)}` : ""}</div>
                      <p className="m-0 mt-0.5 whitespace-pre-line">{c.response}</p>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {open && (
                    <button
                      onClick={() => setRespondTarget(c)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-700 px-4 text-xs font-bold text-white hover:bg-brand-600"
                    >
                      <FaReply size={11} aria-hidden="true" /> Reply
                    </button>
                  )}
                  <button
                    onClick={() => setDeleteTarget(c)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 text-xs font-bold text-red-600 hover:bg-red-50"
                  >
                    <FaTrash size={10} aria-hidden="true" /> Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={!!respondTarget} title={`Reply to ${respondTarget?.tenant?.name || "tenant"}`} onClose={() => setRespondTarget(null)}>
        <form onSubmit={handleRespond}>
          <p className="mb-3 whitespace-pre-line text-sm text-ink-600">{respondTarget?.message}</p>
          <textarea
            value={responseText}
            onChange={(e) => setResponseText(e.target.value)}
            rows={4}
            required
            placeholder="Write your reply…"
            className="mb-4 w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-sm outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
          />
          <div className="flex gap-3">
            <button type="button" onClick={() => setRespondTarget(null)} className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
              {submitting ? "Sending…" : "Send reply"}
            </button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete this message?"
        body={`This permanently removes ${deleteTarget?.tenant?.name || "the tenant"}'s complaint${deleteTarget?.response ? " and your reply" : ""}. It cannot be undone. Payments and the tenant's record are not affected.`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardShell>
  );
}
