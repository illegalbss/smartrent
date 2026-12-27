import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaCheckCircle, FaCopy, FaCrown, FaHourglassHalf, FaLock, FaPaperPlane, FaUniversity, FaWallet } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { Card, Badge, formatDate } from "../../../components/dashboard/UiKit";
import FormField from "../../../components/FormField";
import { STAFF_NAV } from "../../../config/navigation";
import { billingApi } from "../../../api/billing";
import PageHero from "../../../components/dashboard/PageHero";
import { rememberBillingStatus } from "../../../components/dashboard/BillingBanner";

const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;
const ITEM_TEXT = { BASIC: "Manual plan", ADDON: "Online plan" };
const periodText = (p) => (p.period === "YEAR" ? "1 year" : p.months > 1 ? `${p.months} months` : "1 month");
const STATUS_CHIP = { PENDING: ["amber", "Waiting for check"], CONFIRMED: ["green", "Confirmed"], REJECTED: ["red", "Not confirmed"] };
const EMPTY_FORM = { amountPaid: "", paidOn: "", senderName: "", note: "" };

function CopyButton({ value }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
      }
      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-ink-200 px-2.5 py-1 text-xs font-bold text-ink-700 hover:border-brand-300"
    >
      <FaCopy size={10} aria-hidden="true" /> {copied ? "Copied" : "Copy"}
    </button>
  );
}

function StatusCard({ s }) {
  const map = {
    FREE: { tone: "bg-[#E3F2E7] text-[#1F6B3A]", icon: FaCheckCircle, title: "Free for now", body: s.isDemo ? "This is the demo account — it's never charged." : "RentaFlow isn't charging yet. You'll get a free trial when billing starts." },
    TRIAL: { tone: "bg-[#FFF1CC] text-[#6B4E00]", icon: FaHourglassHalf, title: `Free trial — ${s.daysLeft} day${s.daysLeft === 1 ? "" : "s"} left`, body: `Your trial ends on ${formatDate(s.paidUntil)}. Pay before then to keep adding and changing records.` },
    ACTIVE: { tone: "bg-[#E3F2E7] text-[#1F6B3A]", icon: FaCrown, title: "Your plan is active", body: `Paid until ${formatDate(s.paidUntil)} (${s.daysLeft} day${s.daysLeft === 1 ? "" : "s"} left).` },
    EXPIRED: { tone: "bg-[#FBE6E6] text-[#8A1C1C]", icon: FaLock, title: "Payment due — your account is view-only", body: "You can still see all your records, but you can't add or change anything until you pay. Nothing has been deleted." },
  };
  const v = map[s.state] || map.FREE;
  return (
    <div className={`flex items-start gap-3 rounded-2xl px-5 py-4 ${v.tone}`}>
      <v.icon size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <div className="font-display text-lg font-bold">{v.title}</div>
        <div className="mt-0.5 text-sm">{v.body}</div>
        {s.addonActive && <div className="mt-1 text-sm">You&apos;re on the Online plan{s.addonPaidUntil ? ` until ${formatDate(s.addonPaidUntil)}` : ""}.</div>}
      </div>
    </div>
  );
}

export default function Subscription() {
  const [s, setS] = useState(null);
  const [error, setError] = useState("");
  const [item, setItem] = useState("BASIC");
  const [length, setLength] = useState("1"); // "1".."11" months, or "YEAR"
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [receipt, setReceipt] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [sent, setSent] = useState(false);

  function load() {
    billingApi
      .status()
      .then((res) => {
        setS(res.data);
        rememberBillingStatus(res.data);
      })
      .catch((err) => setError(err.message));
  }
  useEffect(load, []);

  const period = length === "YEAR" ? "YEAR" : "MONTH";
  const months = length === "YEAR" ? 12 : Number(length);
  const price = s?.prices ? (period === "YEAR" ? s.prices[item].YEAR : s.prices[item].MONTH * months) : 0;
  const yearSaving = s?.prices ? s.prices[item].MONTH * 12 - s.prices[item].YEAR : 0;

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setFormError("");
    try {
      await billingApi.reportPayment({ item, period, months: String(months), ...form }, receipt);
      setForm(EMPTY_FORM);
      setReceipt(null);
      setShowForm(false);
      setSent(true);
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <DashboardShell hideHeading navItems={STAFF_NAV} title="Subscription" subtitle="Your RentaFlow plan, and how to pay for it">
      <PageHero icon={FaCrown} eyebrow="RentaFlow plan" title="Subscription" subtitle="Your plan, when it renews, and how to pay for it" />
      {error && <div className="mb-4 rounded-xl bg-[#FBE6E6] px-4 py-3 text-sm font-medium text-[#8A1C1C]">{error}</div>}
      {s && (
        <div className="mx-auto max-w-3xl space-y-4">
          <StatusCard s={s} />

          {s.addonActive && (
            <Link
              to="/dashboard/staff/payout-setup"
              className="flex items-center gap-3 rounded-xl bg-[#FBF5E6] px-4 py-3.5 text-sm font-medium text-site-text ring-1 ring-[#EFE6D6] hover:bg-[#F6EBD0]"
            >
              <FaWallet size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
              <span className="flex-1">
                <b>Next:</b> connect your Paystack account so tenants can pay online.
              </span>
              <span className="font-bold text-brand-700">Receiving Rent →</span>
            </Link>
          )}

          {sent && (
            <div className="flex items-start gap-3 rounded-xl bg-[#E3F2E7] px-4 py-3.5 text-sm font-medium text-[#1F6B3A]">
              <FaCheckCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>Thank you — your payment report was sent. RentaFlow will check the bank and confirm it. You&apos;ll get an email, and your account updates by itself once it&apos;s confirmed.</span>
            </div>
          )}

          {!s.isDemo && (
            <Card>
              <h2 className="m-0 font-display text-lg font-bold text-site-text">1. Choose your plan</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {[
                  ["BASIC", "Manual plan", "Everything in RentaFlow. Tenants pay you by transfer, cash or POS and you record it.", FaCrown],
                  ["ADDON", "Online plan", "Everything in the Manual plan, plus tenants pay rent online straight into your own Paystack account.", FaWallet],
                ].map(([key, title, body, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setItem(key)}
                    aria-pressed={item === key}
                    className={`rounded-xl border-2 p-4 text-left transition ${item === key ? "border-brand-700 bg-[#FBF5E6]" : "border-ink-100 hover:border-brand-300"}`}
                  >
                    <div className="flex items-center gap-2 font-bold text-site-text">
                      <Icon size={13} className="text-brand-700" aria-hidden="true" /> {title}
                    </div>
                    <div className="mt-1 text-xs text-ink-500">{body}</div>
                    <div className="mt-2 text-sm font-semibold text-brand-700">
                      {naira(s.prices[key].MONTH)}/month · {naira(s.prices[key].YEAR)}/year
                    </div>
                  </button>
                ))}
              </div>

              <label htmlFor="length" className="mb-1.5 mt-4 block text-sm font-semibold text-ink-700">
                How long?
              </label>
              <select
                id="length"
                value={length}
                onChange={(e) => setLength(e.target.value)}
                className="w-full rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm sm:w-72"
              >
                {Array.from({ length: 11 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={String(m)}>
                    {m} month{m === 1 ? "" : "s"} — {naira(s.prices[item].MONTH * m)}
                  </option>
                ))}
                <option value="YEAR">
                  1 year — {naira(s.prices[item].YEAR)}
                  {yearSaving > 0 ? ` (save ${naira(yearSaving)})` : ""}
                </option>
              </select>
              {item === "ADDON" && (
                <div className="mt-3 rounded-xl bg-site-cream px-4 py-3 text-xs text-ink-600">
                  <b className="text-site-text">You&apos;ll also need a Paystack account.</b> Without a registered business, Paystack asks for your BVN, a valid ID
                  and a bank account in your name; with one, your CAC documents. After your payment is confirmed you connect it under{" "}
                  <Link to="/dashboard/staff/payout-setup" className="font-semibold text-brand-700 underline">
                    Receiving Rent
                  </Link>
                  . <b>Don&apos;t have these?</b> Choose the Manual plan — tenants can still pay into your bank account and tell you in the app.
                </div>
              )}
            </Card>
          )}

          {!s.isDemo && (
            <Card>
              <h2 className="m-0 font-display text-lg font-bold text-site-text">2. Send the money by bank transfer</h2>
              {s.bank ? (
                <div className="mt-3 overflow-hidden rounded-xl border border-ink-100">
                  {[
                    ["Amount", naira(price), null],
                    ["Bank", s.bank.bankName || "—", null],
                    ["Account number", s.bank.accountNumber, s.bank.accountNumber],
                    ["Account name", s.bank.accountName || "—", null],
                    ["Description / narration", s.billingCode, s.billingCode],
                  ].map(([k, v, copy], i) => (
                    <div key={k} className={`flex items-center justify-between gap-3 px-4 py-3 ${i % 2 ? "bg-site-cream" : "bg-white"}`}>
                      <span className="text-sm text-ink-500">{k}</span>
                      <span className="flex items-center gap-2 text-right font-semibold text-site-text">
                        <span className={k === "Account number" || k === "Description / narration" ? "font-mono tracking-wide" : ""}>{v}</span>
                        {copy && <CopyButton value={copy} />}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="m-0 mt-2 text-sm text-ink-500">RentaFlow hasn&apos;t added its bank details yet. Please check back soon.</p>
              )}
              {s.bank && (
                <p className="m-0 mt-3 flex items-start gap-2 text-xs text-ink-500">
                  <FaUniversity size={11} className="mt-0.5 shrink-0" aria-hidden="true" />
                  Please write your code <b className="font-mono">{s.billingCode}</b> in the transfer description, so we can match the money to your account.
                </p>
              )}
            </Card>
          )}

          {!s.isDemo && s.bank && (
            <Card>
              <h2 className="m-0 font-display text-lg font-bold text-site-text">3. Tell us you&apos;ve paid</h2>
              {!showForm ? (
                <>
                  <p className="m-0 mt-2 text-sm text-ink-600">After you&apos;ve made the transfer, fill in a short form so we can find your payment.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(true);
                      setSent(false);
                    }}
                    className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800"
                  >
                    <FaPaperPlane size={12} aria-hidden="true" /> I&apos;ve paid — report my payment
                  </button>
                </>
              ) : (
                <form onSubmit={handleSubmit} className="mt-3" autoComplete="off">
                  <p className="m-0 mb-3 rounded-lg bg-site-cream px-3 py-2 text-sm text-ink-600">
                    Paying for: <b>{ITEM_TEXT[item]}</b>, <b>{periodText({ period, months })}</b> — price <b>{naira(price)}</b>
                  </p>
                  <FormField label="Amount you sent (₦)" name="amountPaid" type="number" placeholder="Type the exact amount" value={form.amountPaid} onChange={set("amountPaid")} required />
                  <FormField label="Date you sent it" name="paidOn" type="date" value={form.paidOn} onChange={set("paidOn")} required />
                  <FormField label="Name on the account you sent from" name="senderName" placeholder="As it shows on your bank app" value={form.senderName} onChange={set("senderName")} required />
                  <FormField label="Note (optional)" name="note" placeholder="Anything we should know" value={form.note} onChange={set("note")} />
                  <label htmlFor="receipt" className="mb-1.5 block text-sm font-semibold text-ink-700">
                    Receipt or screenshot (optional)
                  </label>
                  <input
                    id="receipt"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => setReceipt(e.target.files?.[0] || null)}
                    className="mb-4 block w-full text-sm text-ink-600 file:mr-3 file:rounded-lg file:border-0 file:bg-ink-50 file:px-3 file:py-2 file:text-sm file:font-semibold"
                  />
                  {formError && <p className="mb-3 text-sm font-medium text-red-500">{formError}</p>}
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60"
                    >
                      <FaPaperPlane size={12} aria-hidden="true" /> {submitting ? "Sending…" : "Submit"}
                    </button>
                    <button type="button" onClick={() => setShowForm(false)} className="min-h-[44px] rounded-xl border border-ink-200 px-5 text-sm font-bold text-ink-600 hover:bg-ink-50">
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </Card>
          )}

          {s.payments?.length > 0 && (
            <Card title="Your payments">
              <div className="divide-y divide-ink-100">
                {s.payments.map((p) => {
                  const [tone, label] = STATUS_CHIP[p.status] || ["ink", p.status];
                  return (
                    <div key={p.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-site-text">
                          {naira(p.amountPaid)} · {ITEM_TEXT[p.item]} ({periodText(p)})
                        </div>
                        <div className="text-xs text-ink-500">
                          Sent {formatDate(p.paidOn)} by {p.senderName}
                          {p.status === "CONFIRMED" && p.coversUntil ? ` · covers until ${formatDate(p.coversUntil)}` : ""}
                        </div>
                        {p.status === "REJECTED" && p.reviewNote && <div className="mt-1 text-xs text-[#8A1C1C]">Reason: {p.reviewNote}</div>}
                      </div>
                      <Badge tone={tone}>{label}</Badge>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
