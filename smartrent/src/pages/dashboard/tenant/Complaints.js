import { useEffect, useState } from "react";
import { FaCommentDots, FaComments, FaPaperPlane, FaUserTie } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import PageHero from "../../../components/dashboard/PageHero";
import { EmptyState, formatDate } from "../../../components/dashboard/UiKit";
import { TENANT_NAV } from "../../../config/navigation";
import { complaintsApi } from "../../../api/complaints";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500";

export default function TenantComplaints() {
  const [complaints, setComplaints] = useState(null);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function load() {
    complaintsApi
      .listOwn()
      .then((res) => setComplaints(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, []);
  useAutoRefresh(load);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!message.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      await complaintsApi.create(message.trim());
      setMessage("");
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const list = complaints || [];
  const waiting = list.filter((c) => !c.response && c.status === "OPEN").length;
  const answered = list.filter((c) => c.response).length;

  return (
    <DashboardShell navItems={TENANT_NAV} hideHeading title="Messages" subtitle="Send a message or complaint to your landlord">
      <PageHero
        icon={FaComments}
        eyebrow="Talk to your landlord"
        title="Messages"
        subtitle="Report a problem, ask a question or follow up on a payment"
        stats={[
          { label: "Sent", value: list.length },
          { label: "Waiting", value: waiting },
          { label: "Answered", value: answered },
        ]}
      />

      <form onSubmit={handleSubmit} className="anim-rise mb-6 rounded-[18px] border border-[#EFE6D6] bg-white p-4 sm:p-5" style={{ "--d": "60ms" }}>
        <label htmlFor="new-message" className="block font-display text-lg font-bold text-site-text">
          New message
        </label>
        <p className="m-0 mt-0.5 text-xs text-site-muted">Your landlord or their secretary will reply here.</p>
        <textarea
          id="new-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          required
          placeholder="Type your message…"
          className="mt-3 w-full rounded-xl border border-ink-200 bg-site-cream/40 px-3.5 py-3 text-sm outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
        />
        {error && <p className="mb-0 mt-2 text-sm font-medium text-red-500">{error}</p>}
        <button
          type="submit"
          disabled={submitting || !message.trim()}
          className={`mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white transition hover:bg-brand-600 disabled:opacity-50 sm:w-auto ${ring}`}
        >
          <FaPaperPlane size={12} aria-hidden="true" /> {submitting ? "Sending…" : "Send message"}
        </button>
      </form>

      {!complaints && !error && <p className="text-sm text-site-muted">Loading messages…</p>}
      {complaints && complaints.length === 0 && (
        <EmptyState icon={FaCommentDots} title="No messages yet" body="Messages you send will appear here along with any reply." />
      )}

      {list.length > 0 && (
        <ul className="m-0 list-none space-y-3 p-0">
          {list.map((c, i) => {
            const closed = c.status !== "OPEN";
            const state = c.response ? { label: "Answered", cls: "bg-[#E3F2E7] text-[#1F6B3A]" } : closed ? { label: "Closed", cls: "bg-[#EEEAE3] text-[#4A443D]" } : { label: "Waiting for reply", cls: "bg-[#FFF1CC] text-[#6B4E00]" };
            return (
              <li
                key={c.id}
                className="anim-rise rounded-[18px] border border-[#EFE6D6] bg-white p-4 sm:p-5"
                style={{ "--d": `${Math.min(i, 8) * 50}ms` }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {c.category && <span className="rounded-full bg-[#F6E7BC] px-2.5 py-0.5 text-[11px] font-bold text-brand-700">{c.category}</span>}
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${state.cls}`}>{state.label}</span>
                  <span className="ml-auto text-xs text-site-muted">{formatDate(c.createdAt)}</span>
                </div>
                {/* You */}
                <div className="mt-3 flex justify-end">
                  <div className="max-w-[88%] rounded-2xl rounded-br-md bg-brand-700 px-4 py-2.5 text-sm text-white">
                    <p className="m-0 whitespace-pre-line">{c.message}</p>
                  </div>
                </div>
                {/* Landlord */}
                {c.response && (
                  <div className="mt-2.5 flex items-end gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F6E7BC] text-brand-700">
                      <FaUserTie size={11} aria-hidden="true" />
                    </span>
                    <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-site-cream px-4 py-2.5 text-sm text-site-text">
                      <div className="text-[11px] font-bold text-brand-700">Reply{c.respondedAt ? ` · ${formatDate(c.respondedAt)}` : ""}</div>
                      <p className="m-0 mt-0.5 whitespace-pre-line">{c.response}</p>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </DashboardShell>
  );
}
