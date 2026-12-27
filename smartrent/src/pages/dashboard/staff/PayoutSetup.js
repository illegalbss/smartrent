import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaCheckCircle, FaCopy, FaExternalLinkAlt, FaHeadset, FaIdCard, FaLock, FaSave, FaUniversity, FaUnlink, FaWallet } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { Card, Badge, formatDate } from "../../../components/dashboard/UiKit";
import FormField from "../../../components/FormField";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { STAFF_NAV } from "../../../config/navigation";
import { payoutApi } from "../../../api/payout";
import PageHero from "../../../components/dashboard/PageHero";
import { supportApi } from "../../../api/support";

const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;

function Step({ n, done, title, children }) {
  return (
    <div className="flex items-start gap-4">
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
          done ? "bg-[#E3F2E7] text-[#1F6B3A]" : "bg-brand-700 text-white"
        }`}
        aria-hidden="true"
      >
        {done ? <FaCheckCircle size={14} /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="m-0 text-base font-bold text-site-text">{title}</h3>
        <div className="mt-1.5 text-sm text-ink-600">{children}</div>
      </div>
    </div>
  );
}

// Option 1 — works on any plan: tenants see this account and pay by transfer.
function BankForTenants({ bank, onSaved }) {
  const [editing, setEditing] = useState(!bank);
  const [form, setForm] = useState({ bankName: bank?.bankName || "", accountNumber: bank?.accountNumber || "", accountName: bank?.accountName || "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await payoutApi.saveBank(form);
      setEditing(false);
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await payoutApi.saveBank({ accountNumber: "" });
      setForm({ bankName: "", accountNumber: "", accountName: "" });
      setEditing(true);
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="flex items-start gap-3">
        <FaUniversity size={18} className="mt-1 shrink-0 text-brand-700" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="m-0 font-display text-lg font-bold text-site-text">Option 1 — Bank transfer to your account</h2>
          <p className="m-0 mt-1 text-sm text-ink-600">
            Works on <b>any plan</b>, no Paystack and no papers needed. Your tenants see this account in their app, pay you by transfer, then
            fill in a short &ldquo;I have paid&rdquo; form. It arrives in your <b>Messages</b>, and you record the payment as usual.
          </p>

          {!editing && bank ? (
            <div className="mt-3 rounded-xl border border-ink-100 bg-site-cream px-4 py-3 text-sm">
              <div className="font-semibold text-site-text">{bank.accountName}</div>
              <div className="font-mono tracking-wide text-ink-700">{bank.accountNumber}</div>
              <div className="text-ink-500">{bank.bankName}</div>
              <div className="mt-2 flex gap-2">
                <button onClick={() => setEditing(true)} className="rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-bold text-ink-700 hover:border-brand-300">
                  Change
                </button>
                <button disabled={busy} onClick={remove} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50">
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={save} className="mt-3" autoComplete="off">
              <div className="grid gap-x-4 sm:grid-cols-3">
                <FormField label="Bank name" name="bankName" placeholder="e.g. Access Bank" value={form.bankName} onChange={set("bankName")} required />
                <FormField label="Account number" name="accountNumber" placeholder="10 digits" value={form.accountNumber} onChange={set("accountNumber")} required />
                <FormField label="Account name" name="accountName" value={form.accountName} onChange={set("accountName")} required />
              </div>
              {error && <p className="mb-3 text-sm font-medium text-red-500">{error}</p>}
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60">
                  <FaSave size={12} aria-hidden="true" /> {busy ? "Saving…" : "Save — show to my tenants"}
                </button>
                {bank && (
                  <button type="button" onClick={() => setEditing(false)} className="min-h-[42px] rounded-xl border border-ink-200 px-4 text-sm font-bold text-ink-600">
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </Card>
  );
}

function PaystackRequirements() {
  return (
    <div className="rounded-xl border border-ink-100 bg-site-cream p-4 text-sm text-ink-700">
      <div className="mb-2 flex items-center gap-2 font-bold text-site-text">
        <FaIdCard size={13} className="text-brand-700" aria-hidden="true" /> What Paystack will ask you for
      </div>
      <p className="m-0 font-semibold">If you don&apos;t have a registered business (a &ldquo;Starter&rdquo; account):</p>
      <ul className="m-0 mb-2 mt-1 list-disc space-y-0.5 pl-5">
        <li>Your BVN</li>
        <li>A valid ID — NIN slip, voter&apos;s card, international passport or driver&apos;s licence</li>
        <li>A Nigerian bank account in your own name (rent is paid into it)</li>
        <li>Your phone number and email</li>
      </ul>
      <p className="m-0 font-semibold">If you have a registered business:</p>
      <ul className="m-0 mb-2 mt-1 list-disc space-y-0.5 pl-5">
        <li>Your CAC registration documents</li>
        <li>The business bank account</li>
        <li>ID for the owner or directors</li>
      </ul>
      <p className="m-0 text-xs text-ink-500">
        Paystack checks these itself — RentaFlow never sees them. Paystack may limit how much a Starter account can receive until you add business
        documents. Paystack tells you exactly what it needs when you sign up.
      </p>
      <p className="m-0 mt-2 rounded-lg bg-white px-3 py-2 text-xs text-ink-600">
        <b>Don&apos;t have these?</b> You don&apos;t need Paystack. Stay on the Manual plan and use <b>Option 1</b> above — tenants pay into your bank
        account and tell you through the app — or use <b>Option 3</b> below to ask us for help.
      </p>
    </div>
  );
}

// Option 3 — another provider, or RentaFlow sets it up for them. Sent to
// RentaFlow as a support message; replies show under Help & Support.
const PROVIDERS = ["Flutterwave", "Moniepoint", "OPay", "PalmPay", "Kuda", "Not sure — advise me", "Other"];
function OtherProvider() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ provider: "Flutterwave", setupForMe: false, phone: "", details: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [threadId, setThreadId] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  async function send(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const message = [
        `Preferred provider: ${form.provider}`,
        form.setupForMe ? "Please register / set it up for me." : "I'd like to use this provider for receiving rent.",
        form.phone.trim() ? `Phone / WhatsApp: ${form.phone.trim()}` : null,
        form.details.trim() ? `Details: ${form.details.trim()}` : null,
      ]
        .filter(Boolean)
        .join("\n");
      const r = await supportApi.create("Set up a payment provider for me", message);
      setThreadId(r.data.id);
      setOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const inputCls = "w-full rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm outline-none focus:border-brand-700";
  return (
    <Card>
      <div className="flex items-start gap-3">
        <FaHeadset size={18} className="mt-1 shrink-0 text-brand-700" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="m-0 font-display text-lg font-bold text-site-text">Option 3 — Another provider, or let us set it up</h2>
          <p className="m-0 mt-1 text-sm text-ink-600">
            Prefer Flutterwave, Moniepoint, OPay or another provider? Or want RentaFlow to register and set things up for you? Tell us here and
            we&apos;ll get back to you.
          </p>
          {threadId && (
            <p className="m-0 mt-3 rounded-lg bg-[#E3F2E7] px-3 py-2 text-sm font-medium text-[#1F6B3A]">
              Sent to RentaFlow. We&apos;ll reply by email and under{" "}
              <Link to={`/dashboard/staff/support?thread=${threadId}`} className="underline">
                Help &amp; Support
              </Link>
              .
            </p>
          )}
          {!open ? (
            <button onClick={() => setOpen(true)} className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-xl border-[1.5px] border-brand-700 px-5 text-sm font-bold text-brand-700 hover:bg-[#FBF5E6]">
              <FaHeadset size={12} aria-hidden="true" /> Contact RentaFlow
            </button>
          ) : (
            <form onSubmit={send} className="mt-3 space-y-3" autoComplete="off">
              <div>
                <label htmlFor="op-provider" className="mb-1.5 block text-sm font-semibold text-ink-700">Which provider?</label>
                <select id="op-provider" value={form.provider} onChange={set("provider")} className={inputCls}>
                  {PROVIDERS.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
                <input type="checkbox" checked={form.setupForMe} onChange={set("setupForMe")} className="h-4 w-4" /> Please register / set it up for me
              </label>
              <div>
                <label htmlFor="op-phone" className="mb-1.5 block text-sm font-semibold text-ink-700">Phone or WhatsApp number (optional)</label>
                <input id="op-phone" value={form.phone} onChange={set("phone")} placeholder="So we can call you if needed" className={inputCls} />
              </div>
              <div>
                <label htmlFor="op-details" className="mb-1.5 block text-sm font-semibold text-ink-700">Anything else we should know (optional)</label>
                <textarea id="op-details" rows={3} value={form.details} onChange={set("details")} maxLength={1500} className={inputCls} />
              </div>
              {error && <p className="m-0 text-sm font-medium text-red-500">{error}</p>}
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white disabled:opacity-60">
                  {busy ? "Sending…" : "Send to RentaFlow"}
                </button>
                <button type="button" onClick={() => setOpen(false)} className="min-h-[42px] rounded-xl border border-ink-200 px-4 text-sm font-bold text-ink-600">
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Card>
  );
}

export default function PayoutSetup() {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [keys, setKeys] = useState({ publicKey: "", secretKey: "" });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [copied, setCopied] = useState(false);

  function load() {
    payoutApi
      .status()
      .then((res) => setStatus(res.data))
      .catch((err) => setError(err.message));
  }
  useEffect(load, []);

  async function handleConnect(e) {
    e.preventDefault();
    setSubmitting(true);
    setFormError("");
    setSuccessMsg("");
    try {
      await payoutApi.connectPaystack(keys.publicKey.trim(), keys.secretKey.trim());
      setKeys({ publicKey: "", secretKey: "" });
      setSuccessMsg("Your Paystack account is connected. Now add the webhook link in step 4.");
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDisconnect() {
    setConfirmDisconnect(false);
    setError("");
    try {
      await payoutApi.disconnectPaystack();
      setSuccessMsg("");
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  function copyWebhook() {
    navigator.clipboard?.writeText(status.webhookUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const ready = status && status.addonActive && status.paystackUsable && status.onlinePaymentsLive;

  return (
    <DashboardShell hideHeading navItems={STAFF_NAV} title="Receiving Rent" subtitle="How your tenants pay you">
      <PageHero icon={FaUniversity} eyebrow="Your money" title="Receiving rent" subtitle="How your tenants pay you, and where the money goes" />
      {error && <div className="mb-4 rounded-xl bg-[#FBE6E6] px-4 py-3 text-sm font-medium text-[#8A1C1C]">{error}</div>}

      {status && (
        <div className="mx-auto max-w-3xl space-y-4">
          <BankForTenants key={status.rentBank?.accountNumber || "none"} bank={status.rentBank} onSaved={load} />

          <Card>
            <div className="flex items-start gap-3">
              <FaWallet size={18} className="mt-1 shrink-0 text-brand-700" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <h2 className="m-0 font-display text-lg font-bold text-site-text">Option 2 — Online payments with Paystack</h2>
                <p className="m-0 mt-1 text-sm text-ink-600">
                  Tenants tap &ldquo;Pay rent online&rdquo; and pay by card, transfer or USSD. The money goes straight into <b>your own</b> Paystack
                  account and the payment is recorded by itself — no checking needed.
                </p>
                {ready && (
                  <p className="m-0 mt-2 rounded-lg bg-[#E3F2E7] px-3 py-2 text-sm font-medium text-[#1F6B3A]">
                    Online payments are on{status.paystackKeyMode === "test" ? " (TEST mode — no real money yet)" : ""}.
                  </p>
                )}

                <div className="mt-4 space-y-5">
                  <Step n={1} done={status.addonActive} title="Be on the Online plan">
                    {status.addonActive ? (
                      <p className="m-0">
                        <Badge tone="green">Active</Badge>
                        <span className="ml-2">Online plan{status.addonPaidUntil ? ` until ${formatDate(status.addonPaidUntil)}` : ""}.</span>
                      </p>
                    ) : (
                      <p className="m-0">
                        The Online plan is <b>{naira(status.addon?.monthly)}/month</b> or <b>{naira(status.addon?.yearly)}/year</b> and includes everything in
                        RentaFlow.{" "}
                        <Link to="/dashboard/staff/subscription" className="font-semibold text-brand-700 underline">
                          Choose it on the Subscription page
                        </Link>
                        .
                      </p>
                    )}
                  </Step>

                  <Step n={2} done={status.paystackConnected} title="Open a Paystack account">
                    <p className="m-0 mb-3">
                      Sign up free at{" "}
                      <a href="https://paystack.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-700 underline">
                        paystack.com <FaExternalLinkAlt size={9} aria-hidden="true" />
                      </a>{" "}
                      and finish their checks. You can do this before or after choosing the Online plan.
                    </p>
                    <PaystackRequirements />
                  </Step>

                  <Step n={3} done={status.paystackUsable} title="Connect it to RentaFlow">
                    {!status.addonActive ? (
                      <p className="m-0 text-ink-400">Opens once you&apos;re on the Online plan.</p>
                    ) : status.paystackConnected ? (
                      <div className="space-y-3">
                        <p className="m-0 flex flex-wrap items-center gap-2">
                          <Badge tone={status.paystackUsable ? "green" : "amber"}>{status.paystackUsable ? "Connected" : "Needs attention"}</Badge>
                          <Badge tone={status.paystackKeyMode === "live" ? "brand" : "amber"}>{status.paystackKeyMode === "live" ? "Live mode" : "Test mode"}</Badge>
                          <span className="font-mono text-xs text-ink-500">
                            {status.paystackPublicKey?.slice(0, 12)}…{status.paystackPublicKey?.slice(-4)}
                          </span>
                        </p>
                        {!status.paystackUsable && (
                          <p className="m-0 rounded-lg bg-[#FFF1CC] px-3 py-2 text-xs text-[#6B4E00]">
                            {status.paystackKeyMode === "live" && !status.liveKeysAllowed
                              ? "Live keys aren't accepted yet — RentaFlow is still in test mode. Disconnect and connect your TEST keys for now."
                              : "These keys can't be used any more. Disconnect, then connect your keys again."}
                          </p>
                        )}
                        <button
                          onClick={() => setConfirmDisconnect(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
                        >
                          <FaUnlink size={11} aria-hidden="true" /> Disconnect Paystack
                        </button>
                      </div>
                    ) : (
                      <>
                        <p className="m-0 mb-3">
                          In Paystack, go to <b>Settings → API Keys &amp; Webhooks</b>, copy your <b>Public key</b> and <b>Secret key</b>, and paste them here.
                        </p>
                        {!status.liveKeysAllowed && (
                          <p className="m-0 mb-3 rounded-lg bg-[#FFF1CC] px-3 py-2 text-xs text-[#6B4E00]">
                            RentaFlow is in <b>test mode</b> for now: use your Paystack <b>TEST</b> keys (they start with pk_test_ and sk_test_). No real
                            money moves in test mode.
                          </p>
                        )}
                        <form onSubmit={handleConnect} autoComplete="off">
                          <FormField
                            label="Public key"
                            name="publicKey"
                            placeholder="pk_test_… or pk_live_…"
                            value={keys.publicKey}
                            onChange={(e) => setKeys((k) => ({ ...k, publicKey: e.target.value }))}
                            required
                          />
                          <FormField
                            label="Secret key"
                            name="secretKey"
                            type="password"
                            placeholder="sk_test_… or sk_live_…"
                            value={keys.secretKey}
                            onChange={(e) => setKeys((k) => ({ ...k, secretKey: e.target.value }))}
                            required
                          />
                          <p className="m-0 mb-4 flex items-start gap-2 text-xs text-ink-500">
                            <FaLock size={11} className="mt-0.5 shrink-0" aria-hidden="true" />
                            Your secret key is checked with Paystack, then stored encrypted. Nobody — not your secretary, not RentaFlow staff — can see it
                            again.
                          </p>
                          {formError && <p className="mb-3 text-sm font-medium text-red-500">{formError}</p>}
                          <button
                            type="submit"
                            disabled={submitting}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60"
                          >
                            <FaWallet size={13} aria-hidden="true" /> {submitting ? "Checking with Paystack…" : "Connect Paystack"}
                          </button>
                        </form>
                      </>
                    )}
                    {successMsg && <p className="m-0 mt-3 text-sm font-medium text-[#1F6B3A]">{successMsg}</p>}
                  </Step>

                  {status.addonActive && status.paystackConnected && (
                    <Step n={4} done={false} title="Add this webhook link in Paystack">
                      <p className="m-0">
                        In Paystack, under <b>Settings → API Keys &amp; Webhooks</b>, paste this into <b>Webhook URL</b> (same mode — test or live) and
                        save. It makes sure transfer and USSD payments are recorded even if the tenant closes the page.
                      </p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                        <code className="block min-w-0 flex-1 break-all rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-700">{status.webhookUrl}</code>
                        <button
                          onClick={copyWebhook}
                          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-ink-200 px-3.5 text-xs font-bold text-ink-700 hover:border-brand-300"
                        >
                          <FaCopy size={11} aria-hidden="true" /> {copied ? "Copied" : "Copy link"}
                        </button>
                      </div>
                    </Step>
                  )}

                  {status.addonActive && status.paystackUsable && !status.onlinePaymentsLive && (
                    <p className="m-0 rounded-lg bg-[#FFF1CC] px-3 py-2 text-xs text-[#6B4E00]">
                      All set on your side. RentaFlow hasn&apos;t switched online payments on for everyone yet — your tenants will see &ldquo;Pay rent
                      online&rdquo; as soon as it does.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </Card>

          <OtherProvider />
        </div>
      )}

      <ConfirmDialog
        open={confirmDisconnect}
        title="Disconnect Paystack?"
        body="Tenants will stop seeing “Pay rent online” straight away. Payments already recorded are kept. You can connect again any time."
        confirmLabel="Disconnect"
        danger
        onConfirm={handleDisconnect}
        onCancel={() => setConfirmDisconnect(false)}
      />
    </DashboardShell>
  );
}
