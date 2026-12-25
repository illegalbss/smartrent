import { useCallback, useEffect, useState } from "react";
import { FaCheckCircle, FaDownload, FaPlay, FaReceipt, FaSave, FaTimesCircle, FaUniversity } from "react-icons/fa";
import { billingApi } from "../../api/billing";
import ConfirmDialog from "../ConfirmDialog";
import Modal from "../Modal";
import FormField from "../FormField";
import { formatDate, formatNaira } from "../dashboard/UiKit";

const ITEM_TEXT = { BASIC: "RentaFlow plan", ADDON: "Online Payments add-on" };
const periodText = (p) => (p.period === "YEAR" ? "1 year" : p.months > 1 ? `${p.months} months` : "1 month");
const STATUS = {
  PENDING: ["bg-[#FFF1CC] text-[#6B4E00]", "Waiting"],
  CONFIRMED: ["bg-[#E3F2E7] text-[#1F6B3A]", "Confirmed"],
  REJECTED: ["bg-[#FBE6E6] text-[#8A1C1C]", "Rejected"],
};
const box = "rounded-[18px] border border-[#EFE6D6] bg-white p-5";
const thisMonth = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" }).slice(0, 7);

function Chip({ status }) {
  const [tone, label] = STATUS[status] || ["bg-ink-50 text-ink-600", status];
  return <span className={`inline-flex whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold ${tone}`}>{label}</span>;
}

async function openReceipt(id) {
  const blob = await billingApi.adminReceipt(id);
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function PendingCard({ p, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const short = p.amountPaid < p.amountDue;

  async function run(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[#F3DFA8] bg-[#FFFBF0] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-bold text-ink-900">{p.landlord?.name}</div>
          <div className="text-xs text-ink-500">
            {p.landlord?.email} · code <span className="font-mono font-semibold">{p.landlord?.billingCode || "—"}</span>
          </div>
        </div>
        <div className="text-right">
          <div className="text-xl font-extrabold text-ink-900">{formatNaira(p.amountPaid)}</div>
          {short && <div className="text-xs font-semibold text-[#8A1C1C]">Less than the price ({formatNaira(p.amountDue)})</div>}
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        <div><dt className="inline text-ink-500">For: </dt><dd className="inline font-semibold">{ITEM_TEXT[p.item]} · {periodText(p)}</dd></div>
        <div><dt className="inline text-ink-500">Price: </dt><dd className="inline font-semibold">{formatNaira(p.amountDue)}</dd></div>
        <div><dt className="inline text-ink-500">Sent on: </dt><dd className="inline font-semibold">{formatDate(p.paidOn)}</dd></div>
        <div><dt className="inline text-ink-500">Sender name: </dt><dd className="inline font-semibold">{p.senderName}</dd></div>
        {p.note && <div className="sm:col-span-2"><dt className="inline text-ink-500">Note: </dt><dd className="inline">{p.note}</dd></div>}
      </dl>
      <p className="m-0 mt-2 text-xs text-ink-500">Check your bank app for this money before confirming.</p>
      {error && <p className="m-0 mt-2 text-sm font-medium text-red-600">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => setConfirmOpen(true)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1F6B3A] px-4 text-sm font-bold text-white hover:bg-[#185730] disabled:opacity-60">
          <FaCheckCircle size={12} aria-hidden="true" /> Confirm — money received
        </button>
        <button disabled={busy} onClick={() => setRejectOpen(true)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 px-4 text-sm font-bold text-red-600 hover:bg-red-50 disabled:opacity-60">
          <FaTimesCircle size={12} aria-hidden="true" /> Reject
        </button>
        {p.hasReceipt && (
          <button onClick={() => openReceipt(p.id).catch((e) => setError(e.message))} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-ink-200 px-4 text-sm font-bold text-ink-700 hover:border-brand-300">
            <FaReceipt size={12} aria-hidden="true" /> View receipt
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm this payment?"
        body={`Only confirm if ${formatNaira(p.amountPaid)} from ${p.senderName} is in your bank account. ${p.landlord?.name}'s ${ITEM_TEXT[p.item]} will be extended by ${periodText(p)} and they'll get an email.`}
        confirmLabel="Yes, confirm"
        onConfirm={() => {
          setConfirmOpen(false);
          run(() => billingApi.adminConfirm(p.id));
        }}
        onCancel={() => setConfirmOpen(false)}
      />
      <Modal open={rejectOpen} onClose={() => setRejectOpen(false)} title="Reject this payment">
        <p className="mb-3 text-sm text-ink-600">The landlord will get an email with your reason, and can report it again.</p>
        <FormField label="Reason" name="reason" placeholder="e.g. No transfer found with this name and date" value={reason} onChange={(e) => setReason(e.target.value)} required />
        <button
          disabled={busy || reason.trim().length < 3}
          onClick={() => {
            setRejectOpen(false);
            run(() => billingApi.adminReject(p.id, reason.trim()));
          }}
          className="w-full rounded-xl bg-red-500 py-2.5 text-sm font-bold text-white hover:bg-red-600 disabled:opacity-60"
        >
          Reject payment
        </button>
      </Modal>
    </div>
  );
}

function SettingsCard({ settings, onSaved }) {
  const [form, setForm] = useState(() => ({
    bankName: settings.bankName || "",
    accountNumber: settings.accountNumber || "",
    accountName: settings.accountName || "",
    notifyEmail: settings.notifyEmail || "",
    basicMonthly: String(settings.basicMonthly),
    basicYearly: String(settings.basicYearly),
    addonMonthly: String(settings.addonMonthly),
    addonYearly: String(settings.addonYearly),
    trialDays: String(settings.trialDays),
  }));
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    setError("");
    try {
      await billingApi.adminSaveSettings(form);
      setMsg("Saved.");
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className={box} autoComplete="off">
      <h3 className="m-0 mb-1 flex items-center gap-2 text-sm font-bold text-ink-900">
        <FaUniversity size={13} className="text-brand-700" aria-hidden="true" /> Where landlords pay you
      </h3>
      <p className="m-0 mb-4 text-xs text-ink-500">Landlords see these bank details on their Subscription page.</p>
      <div className="grid gap-x-4 sm:grid-cols-3">
        <FormField label="Bank name" name="bankName" placeholder="e.g. GTBank" value={form.bankName} onChange={set("bankName")} />
        <FormField label="Account number" name="accountNumber" placeholder="10 digits" value={form.accountNumber} onChange={set("accountNumber")} />
        <FormField label="Account name" name="accountName" value={form.accountName} onChange={set("accountName")} />
      </div>
      <FormField label="Email for payment alerts" name="notifyEmail" type="email" placeholder="Leave empty to use your super admin email" value={form.notifyEmail} onChange={set("notifyEmail")} />
      {!settings.mailerConfigured && <p className="-mt-2 mb-4 text-xs font-medium text-[#8A1C1C]">Email sending isn&apos;t set up on this server, so alerts can&apos;t be sent.</p>}

      <h3 className="m-0 mb-3 mt-2 text-sm font-bold text-ink-900">Prices (₦)</h3>
      <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-5">
        <FormField label="Plan / month" name="basicMonthly" type="number" value={form.basicMonthly} onChange={set("basicMonthly")} required />
        <FormField label="Plan / year" name="basicYearly" type="number" value={form.basicYearly} onChange={set("basicYearly")} required />
        <FormField label="Add-on / month" name="addonMonthly" type="number" value={form.addonMonthly} onChange={set("addonMonthly")} required />
        <FormField label="Add-on / year" name="addonYearly" type="number" value={form.addonYearly} onChange={set("addonYearly")} required />
        <FormField label="Free trial (days)" name="trialDays" type="number" value={form.trialDays} onChange={set("trialDays")} required />
      </div>
      {error && <p className="mb-3 text-sm font-medium text-red-600">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60">
          <FaSave size={12} aria-hidden="true" /> {busy ? "Saving…" : "Save"}
        </button>
        {msg && <span className="text-sm font-semibold text-[#1F6B3A]">{msg}</span>}
      </div>
    </form>
  );
}

export default function BillingSection({ landlordCount, onChanged }) {
  const [settings, setSettings] = useState(null);
  const [pending, setPending] = useState(null);
  const [month, setMonth] = useState(thisMonth());
  const [statusFilter, setStatusFilter] = useState("");
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [startOpen, setStartOpen] = useState(false);
  const [startMsg, setStartMsg] = useState("");

  const loadSettings = useCallback(() => billingApi.adminSettings().then((r) => setSettings(r.data)).catch((e) => setError(e.message)), []);
  const loadPending = useCallback(() => billingApi.adminPayments("?status=PENDING").then((r) => setPending(r.data)).catch((e) => setError(e.message)), []);
  const loadList = useCallback(() => {
    const q = new URLSearchParams();
    if (month) q.set("month", month);
    if (statusFilter) q.set("status", statusFilter);
    return billingApi.adminPayments(`?${q}`).then((r) => setList(r.data)).catch((e) => setError(e.message));
  }, [month, statusFilter]);

  useEffect(() => {
    loadSettings();
    loadPending();
  }, [loadSettings, loadPending]);
  useEffect(() => {
    loadList();
  }, [loadList]);

  function afterReview() {
    loadPending();
    loadList();
    loadSettings();
    onChanged?.();
  }

  async function start() {
    setStartOpen(false);
    setError("");
    try {
      const r = await billingApi.adminStart();
      setStartMsg(`Billing started. ${r.data.landlordsOnTrial} landlord${r.data.landlordsOnTrial === 1 ? "" : "s"} now on a free trial until ${formatDate(r.data.trialUntil)}.`);
      loadSettings();
      onChanged?.();
    } catch (err) {
      setError(err.message);
    }
  }

  const confirmed = (list || []).filter((p) => p.status === "CONFIRMED");
  const total = confirmed.reduce((t, p) => t + p.amountPaid, 0);

  return (
    <div className="space-y-5">
      {error && <div className="rounded-xl bg-[#FBE6E6] px-4 py-3 text-sm font-medium text-[#8A1C1C]">{error}</div>}

      {settings && (
        <div className={box}>
          {settings.billingStartedAt ? (
            <p className="m-0 flex items-center gap-2 text-sm text-ink-700">
              <FaCheckCircle className="text-[#1F6B3A]" aria-hidden="true" /> Billing has been on since <b>{formatDate(settings.billingStartedAt)}</b>. New landlords get a {settings.trialDays}-day free trial.
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 text-sm text-ink-700">
                <b>Billing is not on yet</b> — every landlord uses RentaFlow free. When you start it, each landlord gets a {settings.trialDays}-day free trial from that day, then must pay.
                {!settings.accountNumber && <div className="mt-1 text-xs font-medium text-[#8A1C1C]">Add your bank details below first.</div>}
              </div>
              <button
                onClick={() => setStartOpen(true)}
                disabled={!settings.accountNumber}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50"
              >
                <FaPlay size={11} aria-hidden="true" /> Start billing
              </button>
            </div>
          )}
          {startMsg && <p className="m-0 mt-2 text-sm font-semibold text-[#1F6B3A]">{startMsg}</p>}
        </div>
      )}

      <div>
        <h2 className="mb-3 text-sm font-bold text-ink-900">
          Payments to confirm {pending?.length ? <span className="ml-1 rounded-full bg-[#FFF1CC] px-2 py-0.5 text-xs text-[#6B4E00]">{pending.length}</span> : null}
        </h2>
        {pending && pending.length === 0 && <div className={`${box} text-sm text-ink-500`}>Nothing waiting. When a landlord reports a payment, it shows here and you get an email.</div>}
        <div className="space-y-3">
          {(pending || []).map((p) => (
            <PendingCard key={p.id} p={p} onDone={afterReview} />
          ))}
        </div>
      </div>

      <div className={box}>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 className="m-0 text-sm font-bold text-ink-900">Payments report</h2>
          <div className="flex flex-wrap items-center gap-2">
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" className="rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm" />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Status" className="rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm">
              <option value="">All</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="PENDING">Waiting</option>
              <option value="REJECTED">Rejected</option>
            </select>
            <button
              onClick={() => billingApi.adminReport(month ? `?month=${month}` : "", `RentaFlow payments ${month || "all"}.pdf`).catch((e) => setError(e.message))}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-ink-200 px-3.5 text-sm font-bold text-ink-700 hover:border-brand-300"
            >
              <FaDownload size={11} aria-hidden="true" /> PDF
            </button>
          </div>
        </div>
        <p className="m-0 mb-3 text-sm text-ink-600">
          Received (confirmed): <b className="text-ink-900">{formatNaira(total)}</b> from {confirmed.length} payment{confirmed.length === 1 ? "" : "s"}
          {landlordCount ? ` · ${landlordCount} landlords on RentaFlow` : ""}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-ink-400">
              <tr>
                <th className="py-2 pr-3">Sent on</th>
                <th className="py-2 pr-3">Landlord</th>
                <th className="py-2 pr-3">For</th>
                <th className="py-2 pr-3 text-right">Amount</th>
                <th className="py-2 pr-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {(list || []).map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-3 text-ink-600">{formatDate(p.paidOn)}</td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-ink-800">{p.landlord?.name}</div>
                    <div className="text-xs text-ink-400">{p.senderName}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-ink-600">
                    {ITEM_TEXT[p.item]} · {periodText(p)}
                    {p.coversUntil && <div className="text-xs text-ink-400">until {formatDate(p.coversUntil)}</div>}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-semibold text-ink-900">{formatNaira(p.amountPaid)}</td>
                  <td className="py-2.5 pr-3"><Chip status={p.status} /></td>
                </tr>
              ))}
              {list && list.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-ink-400">No payments in this month.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {settings && <SettingsCard key={settings.updatedAt} settings={settings} onSaved={loadSettings} />}

      <ConfirmDialog
        open={startOpen}
        title="Start billing now?"
        body={`Every landlord${landlordCount ? ` (${landlordCount})` : ""} except the demo gets a ${settings?.trialDays}-day free trial starting today. After that, their account becomes view-only until they pay. This can't be undone from here.`}
        confirmLabel="Start billing"
        onConfirm={start}
        onCancel={() => setStartOpen(false)}
      />
    </div>
  );
}
