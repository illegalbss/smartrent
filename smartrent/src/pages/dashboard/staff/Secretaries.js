import { useEffect, useState } from "react";
import { FaPlus, FaUserTie, FaTrash, FaEnvelope, FaPhoneAlt } from "react-icons/fa";
import PageHero, { heroButton } from "../../../components/dashboard/PageHero";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { EmptyState } from "../../../components/dashboard/UiKit";
import Modal from "../../../components/Modal";
import ConfirmDialog from "../../../components/ConfirmDialog";
import FormField from "../../../components/FormField";
import { STAFF_NAV } from "../../../config/navigation";
import { secretariesApi } from "../../../api/secretaries";
import { useAuth } from "../../../context/AuthContext";

function InviteForm({ onSubmit, onCancel, submitting, error }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [inviteLink, setInviteLink] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    const result = await onSubmit(form);
    if (result?.inviteToken) {
      setInviteLink(`${window.location.origin}/accept-invite?token=${result.inviteToken}&role=secretary`);
    }
  }

  if (inviteLink) {
    return (
      <div>
        <p className="text-sm text-ink-600">Secretary invited. Share this activation link with them:</p>
        <div className="mt-3 break-all rounded-lg bg-ink-50 px-3.5 py-2.5 text-xs font-mono text-ink-700">{inviteLink}</div>
        <button
          onClick={() => navigator.clipboard?.writeText(inviteLink)}
          className="mt-3 w-full rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50"
        >
          Copy Link
        </button>
        <button onClick={onCancel} className="mt-2.5 w-full rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600">
          Done
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <FormField label="Full Name" name="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
      <FormField label="Email Address" name="email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} required />
      <FormField label="Phone Number" name="phone" type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
      {error && <p className="mb-4 text-sm font-medium text-red-500">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50">
          Cancel
        </button>
        <button type="submit" disabled={submitting} className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
          {submitting ? "Inviting…" : "Send Invite"}
        </button>
      </div>
    </form>
  );
}

export default function Secretaries() {
  const { user } = useAuth();
  const [secretaries, setSecretaries] = useState(null);
  const [error, setError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  function load() {
    secretariesApi
      .list()
      .then((res) => setSecretaries(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, []);

  async function handleInvite(form) {
    setSubmitting(true);
    setFormError("");
    try {
      const res = await secretariesApi.invite(form);
      load();
      return res.data;
    } catch (err) {
      setFormError(err.message);
      return null;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    try {
      await secretariesApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      load();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    }
  }

  if (user.role !== "landlord") {
    return (
      <DashboardShell navItems={STAFF_NAV} title="Secretaries">
        <EmptyState icon={FaUserTie} title="Landlord access only" body="Only the landlord account can manage secretary access." />
      </DashboardShell>
    );
  }

  return (
    <DashboardShell navItems={STAFF_NAV} hideHeading title="Secretaries" subtitle="Invite and manage secretary/accountant accounts">
      <PageHero
        icon={FaUserTie}
        eyebrow="Your team"
        title="Secretaries"
        subtitle="People who help you register tenants and record payments"
        stats={[
          { label: "Team members", value: (secretaries || []).length },
          { label: "Active", value: (secretaries || []).filter((s) => s.inviteAcceptedAt).length },
          { label: "Invite pending", value: (secretaries || []).filter((s) => !s.inviteAcceptedAt).length },
        ]}
        action={
          <button onClick={() => setShowModal(true)} className={`${heroButton} w-full sm:w-auto`}>
            <FaPlus size={12} aria-hidden="true" /> Invite secretary
          </button>
        }
      />

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}

      {secretaries && secretaries.length === 0 && (
        <EmptyState icon={FaUserTie} title="No secretaries yet" body="Invite a secretary/accountant to help register tenants and manage payments." />
      )}

      {secretaries && secretaries.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {secretaries.map((s, i) => (
            <div key={s.id} className="anim-rise rounded-[18px] border border-[#EFE6D6] bg-white p-4 sm:p-5" style={{ "--d": `${Math.min(i, 8) * 40}ms` }}>
              <div className="flex items-start gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#F6E7BC] font-display text-lg font-bold text-brand-700">
                  {(s.name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="break-words font-display text-lg font-bold leading-tight text-site-text">{s.name}</div>
                  <span className={`mt-0.5 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${s.inviteAcceptedAt ? "bg-[#E3F2E7] text-[#1F6B3A]" : "bg-[#FFF1CC] text-[#6B4E00]"}`}>
                    {s.inviteAcceptedAt ? "Active" : "Invite pending"}
                  </span>
                </div>
                <button onClick={() => setDeleteTarget(s)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-red-50 hover:text-red-600" title="Remove" aria-label={`Remove ${s.name}`}>
                  <FaTrash size={13} />
                </button>
              </div>
              <div className="mt-3 space-y-1 border-t border-[#F3ECDF] pt-3 text-[13px] text-ink-600">
                <div className="flex items-center gap-2 break-all"><FaEnvelope size={11} className="shrink-0 text-brand-700" aria-hidden="true" /> {s.email}</div>
                {s.phone && <div className="flex items-center gap-2"><FaPhoneAlt size={11} className="shrink-0 text-brand-700" aria-hidden="true" /> {s.phone}</div>}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={showModal} title="Invite Secretary" onClose={() => setShowModal(false)}>
        <InviteForm onSubmit={handleInvite} onCancel={() => setShowModal(false)} submitting={submitting} error={formError} />
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Remove this secretary?"
        body={`This will revoke ${deleteTarget?.name}'s access immediately.`}
        confirmLabel="Remove"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardShell>
  );
}
