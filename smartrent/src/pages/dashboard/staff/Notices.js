import { useEffect, useState } from "react";
import { FaPlus, FaBullhorn, FaTrash, FaInfoCircle, FaExclamationTriangle, FaSignOutAlt, FaUsers, FaBuilding, FaUser } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { EmptyState, formatDate } from "../../../components/dashboard/UiKit";
import PageHero, { heroButton } from "../../../components/dashboard/PageHero";
import Modal from "../../../components/Modal";
import ConfirmDialog from "../../../components/ConfirmDialog";
import FormField from "../../../components/FormField";
import { STAFF_NAV } from "../../../config/navigation";
import { noticesApi } from "../../../api/notices";
import { propertiesApi } from "../../../api/properties";
import { tenantsApi } from "../../../api/tenants";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

const KIND = {
  INFO: { label: "Notice", icon: FaInfoCircle, bar: "bg-gold-500", chip: "bg-[#F6E7BC] text-brand-700" },
  WARNING: { label: "Reminder", icon: FaExclamationTriangle, bar: "bg-[#D97706]", chip: "bg-[#FFF1CC] text-[#6B4E00]" },
  VACATE_NOTICE: { label: "Notice to vacate", icon: FaSignOutAlt, bar: "bg-[#8A1C1C]", chip: "bg-[#FBE6E6] text-[#8A1C1C]" },
};

function NoticeForm({ onSubmit, onCancel, submitting, error }) {
  const [form, setForm] = useState({ title: "", message: "", target: "ALL", propertyId: "", tenantId: "", severity: "INFO" });
  const [properties, setProperties] = useState([]);
  const [tenants, setTenants] = useState([]);

  useEffect(() => {
    propertiesApi.list().then((res) => setProperties(res.data)).catch(() => {});
    tenantsApi.list({ limit: 200 }).then((res) => setTenants(res.data)).catch(() => {});
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    onSubmit({
      title: form.title,
      message: form.message,
      severity: form.severity,
      propertyId: form.target === "PROPERTY" ? form.propertyId : undefined,
      tenantId: form.target === "TENANT" ? form.tenantId : undefined,
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <FormField label="Title" name="title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required />

      <div className="mb-4">
        <label className="mb-1.5 block text-sm font-semibold text-ink-700">Send to</label>
        <div className="grid grid-cols-3 gap-2">
          {[
            { value: "ALL", label: "Everyone" },
            { value: "PROPERTY", label: "One Property" },
            { value: "TENANT", label: "One Tenant" },
          ].map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setForm((f) => ({ ...f, target: t.value }))}
              className={`rounded-xl border py-2 text-xs font-bold transition ${
                form.target === t.value ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-500 hover:border-brand-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {form.target === "PROPERTY" && (
        <div className="mb-4">
          <label className="mb-1.5 block text-sm font-semibold text-ink-700">Property</label>
          <select
            value={form.propertyId}
            onChange={(e) => setForm((f) => ({ ...f, propertyId: e.target.value }))}
            required
            className="w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-sm outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
          >
            <option value="">Select a property…</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {form.target === "TENANT" && (
        <div className="mb-4">
          <label className="mb-1.5 block text-sm font-semibold text-ink-700">Tenant</label>
          <select
            value={form.tenantId}
            onChange={(e) => setForm((f) => ({ ...f, tenantId: e.target.value }))}
            required
            className="w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-sm outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
          >
            <option value="">Select a tenant…</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} {t.room ? `— ${t.room.roomNumber} (${t.room.propertyName})` : "(Unassigned)"}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mb-4">
        <label className="mb-1.5 block text-sm font-semibold text-ink-700">Type</label>
        <div className="grid grid-cols-3 gap-2">
          {["INFO", "WARNING", "VACATE_NOTICE"].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setForm((f) => ({ ...f, severity: s }))}
              className={`rounded-xl border py-2 text-xs font-bold transition ${
                form.severity === s ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-500 hover:border-brand-300"
              }`}
            >
              {KIND[s].label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4">
        <label className="mb-1.5 block text-sm font-semibold text-ink-700">Message</label>
        <textarea
          value={form.message}
          onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
          rows={4}
          required
          className="w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-sm outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
        />
      </div>
      {error && <p className="mb-4 text-sm font-medium text-red-500">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50">
          Cancel
        </button>
        <button type="submit" disabled={submitting} className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
          {submitting ? "Posting…" : "Post Notice"}
        </button>
      </div>
    </form>
  );
}

export default function Notices() {
  const [notices, setNotices] = useState(null);
  const [error, setError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  function load() {
    noticesApi
      .listForStaff()
      .then((res) => setNotices(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, []);
  useAutoRefresh(load);

  async function handleSubmit(payload) {
    setSubmitting(true);
    setFormError("");
    try {
      await noticesApi.create(payload);
      setShowModal(false);
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    try {
      await noticesApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      load();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    }
  }

  return (
    <DashboardShell navItems={STAFF_NAV} hideHeading title="Notices" subtitle="Announcements to tenants">
      <PageHero
        icon={FaBullhorn}
        eyebrow="To your tenants"
        title="Notices"
        subtitle="Announcements to everyone, one property, or one tenant"
        stats={[
          { label: "Posted", value: (notices || []).length },
          { label: "To everyone", value: (notices || []).filter((n) => !n.tenant && !n.property).length },
          { label: "Reminders", value: (notices || []).filter((n) => n.severity !== "INFO").length },
        ]}
        action={
          <button onClick={() => setShowModal(true)} className={`${heroButton} w-full sm:w-auto`}>
            <FaPlus size={12} aria-hidden="true" /> Post a notice
          </button>
        }
      />

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}
      {!notices && !error && <p className="text-sm text-site-muted">Loading notices…</p>}

      {notices && notices.length === 0 && (
        <EmptyState icon={FaBullhorn} title="No notices posted yet" body="Post an announcement to everyone, one property, or one tenant." />
      )}

      {notices && notices.length > 0 && (
        <ul className="m-0 list-none space-y-3 p-0">
          {notices.map((n, i) => {
            const k = KIND[n.severity] || KIND.INFO;
            const To = n.tenant ? FaUser : n.property ? FaBuilding : FaUsers;
            return (
              <li key={n.id} className="anim-rise relative overflow-hidden rounded-[18px] border border-[#EFE6D6] bg-white p-4 pl-5 sm:p-5 sm:pl-6" style={{ "--d": `${Math.min(i, 8) * 40}ms` }}>
                <span className={`absolute inset-y-0 left-0 w-1.5 ${k.bar}`} aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${k.chip}`}>
                    <k.icon size={10} aria-hidden="true" /> {k.label}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEEAE3] px-2.5 py-0.5 text-[11px] font-bold text-[#4A443D]">
                    <To size={9} aria-hidden="true" /> {n.tenant ? n.tenant.name : n.property ? n.property.name : "Everyone"}
                  </span>
                  <span className="ml-auto text-xs text-site-muted">{formatDate(n.createdAt)}</span>
                </div>
                <div className="mt-2 flex items-start justify-between gap-3">
                  <h3 className="m-0 font-display text-lg font-bold text-site-text">{n.title}</h3>
                  <button onClick={() => setDeleteTarget(n)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-red-50 hover:text-red-600" title="Delete notice" aria-label={`Delete notice ${n.title}`}>
                    <FaTrash size={12} />
                  </button>
                </div>
                <p className="m-0 mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-700">{n.message}</p>
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={showModal} title="Post a Notice" onClose={() => setShowModal(false)} maxWidth="max-w-xl">
        <NoticeForm onSubmit={handleSubmit} onCancel={() => setShowModal(false)} submitting={submitting} error={formError} />
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete this notice?"
        body={`"${deleteTarget?.title}" will be removed and can no longer be seen.`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardShell>
  );
}
