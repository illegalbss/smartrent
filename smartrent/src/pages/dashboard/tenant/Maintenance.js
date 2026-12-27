import { useEffect, useState } from "react";
import { FaCheck, FaPlus, FaTools } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import PageHero, { heroButton } from "../../../components/dashboard/PageHero";
import { EmptyState, formatDate } from "../../../components/dashboard/UiKit";
import Modal from "../../../components/Modal";
import FormField from "../../../components/FormField";
import { TENANT_NAV } from "../../../config/navigation";
import { maintenanceApi } from "../../../api/maintenance";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

const STEPS = [
  { key: "PENDING", label: "Reported" },
  { key: "IN_PROGRESS", label: "Being fixed" },
  { key: "COMPLETED", label: "Fixed" },
];
const STATUS_CHIP = {
  PENDING: { label: "Pending", cls: "bg-[#FFF1CC] text-[#6B4E00]" },
  IN_PROGRESS: { label: "In progress", cls: "bg-[#F6E7BC] text-brand-700" },
  COMPLETED: { label: "Fixed", cls: "bg-[#E3F2E7] text-[#1F6B3A]" },
};

function RequestForm({ onSubmit, onCancel, submitting, error }) {
  const [form, setForm] = useState({ title: "", description: "" });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(form);
      }}
    >
      <FormField label="What needs fixing?" name="title" placeholder="e.g. Leaking tap" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required />
      <div className="mb-4">
        <label htmlFor="repair-details" className="mb-1.5 block text-sm font-semibold text-ink-700">
          Details
        </label>
        <textarea
          id="repair-details"
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          rows={4}
          required
          placeholder="Where is it, and what's wrong?"
          className="w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-sm outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
        />
      </div>
      {error && <p className="mb-4 text-sm font-medium text-red-500">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50">
          Cancel
        </button>
        <button type="submit" disabled={submitting} className="flex-1 rounded-xl bg-brand-700 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
          {submitting ? "Sending…" : "Send request"}
        </button>
      </div>
    </form>
  );
}

// Reported → Being fixed → Fixed
function Progress({ status }) {
  const at = Math.max(0, STEPS.findIndex((s) => s.key === status));
  return (
    <ol className="m-0 mt-4 flex list-none items-start p-0" aria-label={`Progress: ${STEPS[at].label}`}>
      {STEPS.map((s, i) => {
        const done = i <= at;
        return (
          <li key={s.key} className="relative flex flex-1 flex-col items-center text-center">
            {i > 0 && <span className={`absolute right-1/2 top-3 h-0.5 w-full ${i <= at ? "bg-brand-700" : "bg-[#EFE6D6]"}`} aria-hidden="true" />}
            <span
              className={`relative z-[1] flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ${
                done ? "bg-brand-700 text-gold-300" : "border-2 border-[#EFE6D6] bg-white text-ink-300"
              }`}
            >
              {done ? <FaCheck size={9} aria-hidden="true" /> : i + 1}
            </span>
            <span className={`mt-1 text-[11px] font-semibold ${done ? "text-brand-700" : "text-ink-400"}`}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function TenantMaintenance() {
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  function load() {
    maintenanceApi
      .listOwn()
      .then((res) => setRequests(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, []);
  useAutoRefresh(load);

  async function handleSubmit(form) {
    setSubmitting(true);
    setFormError("");
    try {
      await maintenanceApi.create(form);
      setShowModal(false);
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const list = requests || [];
  const count = (k) => list.filter((r) => r.status === k).length;

  return (
    <DashboardShell navItems={TENANT_NAV} hideHeading title="Repairs" subtitle="Report a problem with your room or shop and track it">
      <PageHero
        icon={FaTools}
        eyebrow="Repairs & maintenance"
        title="Repairs"
        subtitle="Tell your landlord what needs fixing and follow its progress"
        stats={[
          { label: "Pending", value: count("PENDING") },
          { label: "Being fixed", value: count("IN_PROGRESS") },
          { label: "Fixed", value: count("COMPLETED") },
        ]}
        action={
          <button type="button" onClick={() => setShowModal(true)} className={`${heroButton} w-full sm:w-auto`}>
            <FaPlus size={12} aria-hidden="true" /> Report a problem
          </button>
        }
      />

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}
      {!requests && !error && <p className="text-sm text-site-muted">Loading requests…</p>}

      {requests && requests.length === 0 && (
        <EmptyState icon={FaTools} title="No repair requests yet" body="Report a problem and your landlord or secretary will be told straight away." />
      )}

      {list.length > 0 && (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 lg:grid-cols-2">
          {list.map((r, i) => {
            const chip = STATUS_CHIP[r.status] || STATUS_CHIP.PENDING;
            return (
              <li
                key={r.id}
                className="anim-rise rounded-[18px] border border-[#EFE6D6] bg-white p-4 sm:p-5"
                style={{ "--d": `${Math.min(i, 8) * 50}ms` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="m-0 font-display text-lg font-bold leading-tight text-site-text">{r.title}</h3>
                    <div className="mt-0.5 text-xs text-site-muted">Reported {formatDate(r.createdAt)}</div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${chip.cls}`}>{chip.label}</span>
                </div>
                <p className="m-0 mt-2 whitespace-pre-line text-sm text-ink-700">{r.description}</p>
                <Progress status={r.status} />
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={showModal} title="Report a problem" onClose={() => setShowModal(false)}>
        <RequestForm onSubmit={handleSubmit} onCancel={() => setShowModal(false)} submitting={submitting} error={formError} />
      </Modal>
    </DashboardShell>
  );
}
