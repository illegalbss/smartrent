import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaCheckCircle, FaCreditCard, FaUniversity, FaMobileAlt, FaEnvelope, FaBuilding, FaReceipt, FaTools, FaBullhorn, FaComments, FaBook, FaMapMarkerAlt } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { Badge, formatDate, formatNaira } from "../../../components/dashboard/UiKit";
import Modal from "../../../components/Modal";
import { TENANT_NAV } from "../../../config/navigation";
import { api } from "../../../api/client";
import { paymentsApi } from "../../../api/payments";
import { complaintsApi } from "../../../api/complaints";
import { payWithPaystack } from "../../../utils/paystack";
import { useAuth } from "../../../context/AuthContext";
import { unitName } from "../../../utils/unitName";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

const PAYMENT_METHODS = [
  { value: "card", label: "Pay with Card", sub: "Visa, Mastercard, Verve", icon: FaCreditCard, channels: ["card"] },
  { value: "bank_transfer", label: "Bank Transfer", sub: "Transfer directly to a Paystack account", icon: FaUniversity, channels: ["bank_transfer"] },
  { value: "ussd", label: "USSD", sub: "Pay using your bank's USSD code", icon: FaMobileAlt, channels: ["ussd"] },
];

const FREQUENCY_LABEL = { MONTHLY: "month", QUARTERLY: "quarter", YEARLY: "year" };
const PAY_STATUS = { PAID: { tone: "green", label: "Paid" }, PARTIAL: { tone: "amber", label: "Part-paid" }, OWING: { tone: "red", label: "Owing" } };
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500";
const panel = "rounded-[18px] border border-[#EFE6D6] bg-white p-5";

function dueInfo(ps) {
  let chip = { tone: "green", label: "Up to date" };
  let line = ps?.nextDueDate ? `Next rent due ${formatDate(ps.nextDueDate)}` : "No rent due yet";
  if (ps?.isOverdue) {
    chip = { tone: "red", label: "Overdue" };
    line = `Was due ${formatDate(ps.nextDueDate)} · ${Math.abs(ps.daysUntilDue)} day${Math.abs(ps.daysUntilDue) === 1 ? "" : "s"} ago`;
  } else if (ps?.daysUntilDue === 0) {
    chip = { tone: "amber", label: "Due today" };
    line = `Due today, ${formatDate(ps.nextDueDate)}`;
  } else if (ps?.daysUntilDue !== null && ps?.daysUntilDue !== undefined && ps.daysUntilDue <= 14) {
    chip = { tone: "amber", label: "Due soon" };
    line = `Due in ${ps.daysUntilDue} day${ps.daysUntilDue === 1 ? "" : "s"}, on ${formatDate(ps.nextDueDate)}`;
  }
  return { chip, line };
}

// Property first: where they live, then what they owe.
function TenancyHero({ profile, firstName }) {
  const ps = profile.paymentStatus;
  const outstanding = Number(ps?.outstanding || 0);
  const info = dueInfo(ps);
  const chip = outstanding > 0 && info.chip.tone === "green" ? { tone: "amber", label: "Balance to pay" } : info.chip;
  const line = info.line;
  const room = profile.room;
  const isStore = room.unitType === "COMMERCIAL";
  return (
    <div className="anim-rise overflow-hidden rounded-[22px] shadow-[0_10px_30px_rgba(60,10,10,0.16)]" style={{ "--d": "0ms" }}>
      <div className="relative bg-gradient-to-br from-brand-700 via-[#6E1F1F] to-[#3E0B0B] px-5 pb-6 pt-5 text-white sm:px-7">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gold-500/15" aria-hidden="true" />
        <div className="text-[13px] text-[#F3D9A0]">Hello, {firstName}</div>
        <div className="mt-2 flex items-start gap-3">
          <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold-500 text-brand-700">
            <FaBuilding size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="font-display text-[22px] font-bold leading-tight sm:text-[26px]">{room.property.name}</div>
            <div className="mt-0.5 flex items-start gap-1.5 text-[13px] text-[#EBD9D9]">
              <FaMapMarkerAlt size={11} className="mt-[3px] shrink-0" aria-hidden="true" />
              <span className="line-clamp-2">{room.property.address}</span>
            </div>
            <div className="mt-2 inline-flex rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/20">
              {unitName(room.roomNumber, isStore)} · {formatNaira(room.rentAmount)} per {FREQUENCY_LABEL[room.rentFrequency || "YEARLY"]}
            </div>
          </div>
        </div>
      </div>
      <div className="bg-white px-5 py-5 sm:px-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-[13px] text-site-muted">{outstanding > 0 ? "Balance due" : "Balance"}</div>
            <div className={`font-display text-[38px] font-bold leading-none ${outstanding > 0 ? "text-[#8A1C1C]" : "text-[#1F6B3A]"}`}>{formatNaira(outstanding)}</div>
          </div>
          <Badge tone={chip.tone}>{chip.label}</Badge>
        </div>
        <div className="mt-2 text-[13px] text-site-muted">{line}</div>
        <LeaseBar start={profile.dateCommencement} end={profile.dateExpiration} />
      </div>
    </div>
  );
}

// How far through the lease they are.
function LeaseBar({ start, end }) {
  if (!start || !end) return null;
  const s0 = new Date(start).getTime();
  const e0 = new Date(end).getTime();
  if (!(e0 > s0)) return null;
  const now = Date.now();
  const pct = Math.min(100, Math.max(0, ((now - s0) / (e0 - s0)) * 100));
  const daysLeft = Math.ceil((e0 - now) / 86400000);
  return (
    <div className="mt-4">
      <div className="flex justify-between text-[11px] font-semibold uppercase tracking-wide text-site-muted">
        <span>Lease {formatDate(start)}</span>
        <span>{formatDate(end)}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#F1E8D8]">
        <div className="anim-grow h-full rounded-full bg-gradient-to-r from-gold-500 to-brand-700" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1 text-xs text-site-muted">
        {daysLeft > 0 ? `${daysLeft} day${daysLeft === 1 ? "" : "s"} left on your lease` : "Your lease has ended — talk to your landlord about renewal."}
      </div>
    </div>
  );
}

const QUICK = [
  { to: "/dashboard/tenant/payments", label: "Receipts", icon: FaReceipt },
  { to: "/dashboard/tenant/maintenance", label: "Repairs", icon: FaTools },
  { to: "/dashboard/tenant/notices", label: "Notices", icon: FaBullhorn },
  { to: "/dashboard/tenant/complaints", label: "Messages", icon: FaComments },
  { to: "/dashboard/tenant/house-rules", label: "House rules", icon: FaBook },
];
function QuickActions() {
  return (
    <div className="anim-rise grid grid-cols-5 gap-2 sm:gap-3" style={{ "--d": "80ms" }}>
      {QUICK.map((q) => (
        <Link
          key={q.to}
          to={q.to}
          className={`flex flex-col items-center gap-1.5 rounded-2xl border border-[#EFE6D6] bg-white px-1 py-3 text-center transition hover:border-brand-300 motion-safe:hover:-translate-y-0.5 ${ring}`}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F6E7BC] text-brand-700">
            <q.icon size={15} aria-hidden="true" />
          </span>
          <span className="text-[11px] font-semibold leading-tight text-site-text sm:text-xs">{q.label}</span>
        </Link>
      ))}
    </div>
  );
}

// The landlord's bank account, if they've added one, for paying by transfer.
function LandlordBank({ bank }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3 rounded-xl border border-[#EFE6D6] bg-site-cream px-4 py-3 text-sm">
      <div className="text-xs font-semibold uppercase tracking-wide text-site-muted">Pay by transfer to</div>
      <div className="mt-1 font-semibold text-site-text">{bank.accountName}</div>
      <div className="flex items-center gap-2">
        <span className="font-mono text-base tracking-wide">{bank.accountNumber}</span>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard?.writeText(bank.accountNumber).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            })
          }
          className={`rounded-lg border border-ink-200 bg-white px-2 py-0.5 text-xs font-bold text-ink-700 ${ring}`}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="text-site-muted">{bank.bankName}</div>
    </div>
  );
}

const METHODS = ["Bank transfer", "Cash", "POS", "Mobile money", "Other"];
const EMPTY_REPORT = { amount: "", paidOn: "", method: "Bank transfer", senderName: "", reference: "", note: "" };
const inputCls = "w-full rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm outline-none focus:border-brand-700";

// "I have paid": the tenant types in the details themselves; it goes to the
// landlord's Messages as a payment report so they can check and record it.
function ReportPayment() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_REPORT);
  const [state, setState] = useState("idle"); // idle | sending | sent
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setState("sending");
    setError("");
    try {
      await complaintsApi.reportPayment(form);
      setForm(EMPTY_REPORT);
      setOpen(false);
      setState("sent");
    } catch (err) {
      setError(err.message);
      setState("idle");
    }
  }

  if (state === "sent" && !open) {
    return (
      <div role="status" className="m-0 mt-3 rounded-xl bg-[#E3F2E7] px-4 py-3 text-sm font-medium text-[#1F6B3A]">
        <span className="flex items-center gap-2">
          <FaCheckCircle size={14} aria-hidden="true" /> Sent to your landlord. Once they check and record it, your receipt will appear below.
        </span>
        <button type="button" onClick={() => setOpen(true)} className="mt-1 text-xs font-bold underline">
          Report another payment
        </button>
      </div>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`mt-3 flex min-h-[48px] w-full items-center justify-center rounded-xl border-[1.5px] border-brand-700 bg-white px-4 font-bold text-brand-700 transition motion-safe:hover:-translate-y-0.5 ${ring}`}
      >
        I have paid — tell my landlord
      </button>
    );
  }
  const label = "mb-1.5 block text-sm font-semibold text-ink-700";
  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-xl border border-[#EFE6D6] p-4" autoComplete="off">
      <div className="font-bold text-site-text">Tell your landlord about your payment</div>
      <div>
        <label htmlFor="rp-amount" className={label}>Amount you paid (₦) <span className="text-red-500">*</span></label>
        <input id="rp-amount" type="number" inputMode="decimal" min="1" placeholder="Type the exact amount" value={form.amount} onChange={set("amount")} required className={inputCls} />
      </div>
      <div>
        <label htmlFor="rp-date" className={label}>Date you paid <span className="text-red-500">*</span></label>
        <input id="rp-date" type="date" value={form.paidOn} onChange={set("paidOn")} required className={inputCls} />
      </div>
      <div>
        <label htmlFor="rp-method" className={label}>How you paid <span className="text-red-500">*</span></label>
        <select id="rp-method" value={form.method} onChange={set("method")} className={inputCls}>
          {METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      {form.method !== "Cash" && (
        <div>
          <label htmlFor="rp-sender" className={label}>
            Name on the account you paid from {form.method === "Bank transfer" && <span className="text-red-500">*</span>}
          </label>
          <input id="rp-sender" placeholder="As it shows on your bank app" value={form.senderName} onChange={set("senderName")} required={form.method === "Bank transfer"} className={inputCls} />
        </div>
      )}
      <div>
        <label htmlFor="rp-ref" className={label}>Transaction reference (optional)</label>
        <input id="rp-ref" placeholder="From your bank app or receipt" value={form.reference} onChange={set("reference")} className={inputCls} />
      </div>
      <div>
        <label htmlFor="rp-note" className={label}>Note (optional)</label>
        <input id="rp-note" placeholder="e.g. Rent for January" value={form.note} onChange={set("note")} className={inputCls} />
      </div>
      {error && (
        <p role="alert" className="m-0 text-sm text-[#8A1C1C]">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={state === "sending"} className={`min-h-[48px] flex-1 rounded-xl bg-brand-700 px-4 font-bold text-white disabled:opacity-60 ${ring}`}>
          {state === "sending" ? "Sending…" : "Send to my landlord"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={`min-h-[48px] rounded-xl border border-ink-200 px-4 font-bold text-ink-600 ${ring}`}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function TenantDashboard() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);
  const [payMessage, setPayMessage] = useState("");
  const [showMethodModal, setShowMethodModal] = useState(false);
  const [enableRecurring, setEnableRecurring] = useState(false);

  function loadProfile() {
    api
      .get("/tenant/profile")
      .then((res) => setProfile(res.data))
      .catch((err) => setError(err.message));
    api
      .get("/tenant/payments")
      .then((res) => setPayments(res.data))
      .catch(() => setPayments([]));
  }

  useEffect(loadProfile, []);
  useAutoRefresh(loadProfile);

  async function handlePayRent(channels) {
    setShowMethodModal(false);
    setError("");
    setPayMessage("");
    setPaying(true);
    try {
      const { data } = await paymentsApi.paystackInitialize(enableRecurring);
      await payWithPaystack({
        publicKey: data.publicKey,
        email: data.email,
        amount: data.amount,
        reference: data.reference,
        channels,
        subaccount: data.subaccount,
        bearer: data.bearer,
        plan: data.plan,
        onSuccess: async (reference) => {
          try {
            await paymentsApi.paystackVerify(reference);
            setPayMessage("Payment confirmed — thank you! Your payment history has been updated.");
            loadProfile();
          } catch (err) {
            setError(err.message);
          } finally {
            setPaying(false);
          }
        },
        onClose: () => setPaying(false),
      });
    } catch (err) {
      setError(err.message);
      setPaying(false);
    }
  }

  const firstName = user.fullName?.split(" ")[0];

  return (
    <DashboardShell navItems={TENANT_NAV} title={`Hello, ${firstName}`} subtitle="Your tenancy at a glance">
      {error && <div className="mb-4 rounded-xl bg-[#FBE6E6] px-4 py-3 text-sm font-medium text-[#8A1C1C]">{error}</div>}
      {!user.email && (
        <div className="mb-4 flex flex-col gap-3 rounded-xl bg-[#FFF1CC] px-4 py-3 text-sm text-[#6B4E00] sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-start gap-2">
            <FaEnvelope size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              <span className="font-semibold">Add an email to your account.</span> If you ever forget your password, we'll send you a
              reset link there — without it, you'll have to ask your landlord for a new login link.
            </span>
          </span>
          <Link
            to="/dashboard/tenant/settings"
            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-gold-500 px-4 text-sm font-bold text-site-text ${ring}`}
          >
            Add Email
          </Link>
        </div>
      )}
      {payMessage && (
        <div role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-[#E3F2E7] px-4 py-3 text-sm font-medium text-[#1F6B3A]">
          <FaCheckCircle size={13} aria-hidden="true" /> {payMessage}
        </div>
      )}

      {profile && (
        <div className="mx-auto max-w-3xl space-y-4">
          {!profile.room && (
            <div className="rounded-xl bg-[#FFF1CC] px-4 py-3 text-sm font-medium text-[#6B4E00]">
              You haven't been assigned to a room yet. Contact your landlord or secretary.
            </div>
          )}

          {profile.room && (
            <>
              <TenancyHero profile={profile} firstName={firstName} />
              <QuickActions />

              <div className={`${panel} anim-rise`} style={{ "--d": "140ms" }}>
                <h2 className="m-0 font-display text-lg font-bold">How to pay</h2>
                <p className="m-0 mt-1 text-[13px] text-site-muted">
                  {profile.onlinePaymentsAvailable
                    ? "Pay online below, or pay your landlord directly by transfer or cash and then let them know here."
                    : "Pay your landlord directly by transfer, cash or POS, then let them know here so they can record it."}
                </p>
                {profile.landlordBank && <LandlordBank bank={profile.landlordBank} />}
                {/* Only shown when online payment is actually set up for this landlord. */}
                {profile.onlinePaymentsAvailable && (
                  <button
                    onClick={() => setShowMethodModal(true)}
                    disabled={paying}
                    className={`mt-3 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-gold-500 px-4 font-bold text-site-text transition disabled:opacity-60 motion-safe:enabled:hover:-translate-y-0.5 ${ring}`}
                  >
                    {paying ? "Opening secure payment…" : `Pay rent online — ${formatNaira(profile.room.rentAmount)}`}
                  </button>
                )}
                <ReportPayment />
              </div>

              <div className={`${panel} anim-rise`} style={{ "--d": "200ms" }}>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="m-0 font-display text-lg font-bold">Recent payments</h2>
                  <Link to="/dashboard/tenant/payments" className={`text-sm font-semibold text-brand-700 hover:underline ${ring}`}>
                    See all
                  </Link>
                </div>
                {!payments ? (
                  <p className="m-0 mt-3 text-sm text-site-muted">Loading…</p>
                ) : payments.length === 0 ? (
                  <p className="m-0 mt-3 text-sm text-site-muted">No payments recorded yet.</p>
                ) : (
                  <ul className="m-0 mt-2 list-none p-0">
                    {payments.slice(0, 3).map((p) => {
                      const s = PAY_STATUS[p.status] || { tone: "ink", label: p.status };
                      return (
                        <li key={p.id} className="flex items-center gap-3 border-t border-[#F3ECDF] py-3 first:border-t-0">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E3F2E7] text-[#1F6B3A]">
                            <FaReceipt size={13} aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-grow">
                            <div className="text-sm font-semibold">Paid {formatDate(p.datePaid)}</div>
                            <div className="text-xs text-site-muted">
                              {formatNaira(p.amount)} · #{p.id.slice(-8).toUpperCase()}
                            </div>
                          </div>
                          <Badge tone={s.tone}>{s.label}</Badge>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className={`${panel} anim-rise`} style={{ "--d": "260ms" }}>
                <h2 className="m-0 font-display text-lg font-bold">Your tenancy</h2>
                <dl className="m-0 mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-2">
                  {[
                    ["Property", profile.room.property.name],
                    ["Address", profile.room.property.address],
                    ["Room", profile.room.roomNumber],
                    ["Rent", `${formatNaira(profile.room.rentAmount)} per ${FREQUENCY_LABEL[profile.room.rentFrequency || "YEARLY"]}`],
                    ["Date commenced", formatDate(profile.dateCommencement)],
                    ["Date of expiration", formatDate(profile.dateExpiration)],
                    ["Renewal date", formatDate(profile.dateRenewal)],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-3 sm:block">
                      <dt className="text-site-muted">{label}</dt>
                      <dd className="m-0 text-right font-semibold sm:text-left">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </>
          )}

          <p className="text-xs text-site-muted">
            Tenancy documents (agreement, ID, referee form) are managed by your Landlord/Secretary and are not viewable from your account.
          </p>
        </div>
      )}

      <Modal open={showMethodModal} title="Select Payment Method" onClose={() => setShowMethodModal(false)}>
        <div className="space-y-2.5">
          {PAYMENT_METHODS.map((m) => (
            <button
              key={m.value}
              onClick={() => handlePayRent(m.channels)}
              className={`flex min-h-[56px] w-full items-center gap-3.5 rounded-xl border border-site-border px-4 py-3 text-left transition hover:border-brand-300 hover:bg-site-cream ${ring}`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F6E7BC] text-brand-700">
                <m.icon size={16} aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-bold text-site-text">{m.label}</span>
                <span className="block text-xs text-site-muted">{m.sub}</span>
              </span>
            </button>
          ))}
        </div>
        <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-site-cream px-3.5 py-3">
          <input
            type="checkbox"
            checked={enableRecurring}
            onChange={(e) => setEnableRecurring(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-site-border text-brand-700 focus:ring-gold-500"
          />
          <span className="text-xs text-site-muted">
            <span className="font-semibold text-site-text">Auto-pay my rent going forward</span> — automatically charge this payment method
            again each {FREQUENCY_LABEL[profile?.room?.rentFrequency || "YEARLY"]}, matching your lease.
          </span>
        </label>
        <p className="mt-3 text-xs text-site-muted">
          All methods are processed securely through Paystack — you'll complete payment in the window that opens next.
        </p>
      </Modal>
    </DashboardShell>
  );
}
