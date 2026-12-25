import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaCheckCircle, FaCopy, FaExternalLinkAlt, FaLock, FaUnlink, FaWallet } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { Card, Badge } from "../../../components/dashboard/UiKit";
import FormField from "../../../components/FormField";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { STAFF_NAV } from "../../../config/navigation";
import { payoutApi } from "../../../api/payout";

const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;

function Step({ n, done, title, children }) {
  return (
    <Card>
      <div className="flex items-start gap-4">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            done ? "bg-[#E3F2E7] text-[#1F6B3A]" : "bg-brand-700 text-white"
          }`}
          aria-hidden="true"
        >
          {done ? <FaCheckCircle size={16} /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 font-display text-lg font-bold text-site-text">{title}</h2>
          <div className="mt-2 text-sm text-ink-600">{children}</div>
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
      setSuccessMsg("Your Paystack account is connected. Now add the webhook link below in Paystack.");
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
    <DashboardShell navItems={STAFF_NAV} title="Online Payments" subtitle="Let tenants pay rent online, straight into your own Paystack account">
      {error && <div className="mb-4 rounded-xl bg-[#FBE6E6] px-4 py-3 text-sm font-medium text-[#8A1C1C]">{error}</div>}

      {status && (
        <div className="mx-auto max-w-3xl space-y-4">
          {/* Where things stand, in one line. */}
          <div
            className={`flex items-start gap-3 rounded-xl px-4 py-3.5 text-sm font-medium ${
              ready ? "bg-[#E3F2E7] text-[#1F6B3A]" : "bg-[#FFF1CC] text-[#6B4E00]"
            }`}
          >
            <FaWallet size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              {ready
                ? `Online payments are on. Tenants see "Pay rent online" and the money goes straight into your Paystack account${status.paystackKeyMode === "test" ? " (TEST mode — no real money yet)" : ""}.`
                : !status.addonActive
                  ? "Online payments are optional. Until you set them up, you keep recording rent payments manually — everything else works as normal."
                  : !status.paystackConnected
                    ? "Your add-on is active. Connect your Paystack account below to start."
                    : !status.onlinePaymentsLive
                      ? "Your Paystack account is connected. RentaFlow hasn't switched online payments on yet — tenants will see “Pay rent online” as soon as it does."
                      : "Your Paystack account needs attention — see below."}
            </span>
          </div>

          <Step n={1} done={status.addonActive} title="Subscribe to Online Payments">
            {status.addonActive ? (
              <p className="m-0">
                <Badge tone="green">Active</Badge>{" "}
                <span className="ml-1">
                  Your Online Payments add-on is active{status.addonPaidUntil ? ` until ${new Date(status.addonPaidUntil).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}.
                </span>
              </p>
            ) : (
              <>
                <p className="m-0">
                  Online rent payment is an add-on: <b>{naira(status.addon?.monthly)}/month</b> or <b>{naira(status.addon?.yearly)}/year</b>.
                </p>
                <p className="m-0 mt-2">
                  Pay for it on the{" "}
                  <Link to="/dashboard/staff/subscription" className="font-semibold text-brand-700 underline">
                    Subscription
                  </Link>{" "}
                  page (choose &ldquo;Online Payments add-on&rdquo;). Once your payment is confirmed, step 2 opens here.
                </p>
              </>
            )}
            {status.addon?.feeNote && <p className="m-0 mt-2 text-xs text-ink-500">{status.addon.feeNote}</p>}
          </Step>

          <Step n={2} done={status.paystackUsable} title="Connect your own Paystack account">
            {!status.addonActive ? (
              <p className="m-0 text-ink-400">Opens after you subscribe in step 1.</p>
            ) : status.paystackConnected ? (
              <div className="space-y-3">
                <p className="m-0 flex flex-wrap items-center gap-2">
                  <Badge tone={status.paystackUsable ? "green" : "amber"}>{status.paystackUsable ? "Connected" : "Needs attention"}</Badge>
                  <Badge tone={status.paystackKeyMode === "live" ? "brand" : "amber"}>{status.paystackKeyMode === "live" ? "Live mode" : "Test mode"}</Badge>
                  <span className="font-mono text-xs text-ink-500">{status.paystackPublicKey?.slice(0, 12)}…{status.paystackPublicKey?.slice(-4)}</span>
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
                <ol className="m-0 mb-4 list-decimal space-y-1 pl-5">
                  <li>
                    Open or log in to your Paystack account at{" "}
                    <a href="https://dashboard.paystack.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-700 underline">
                      dashboard.paystack.com <FaExternalLinkAlt size={9} aria-hidden="true" />
                    </a>{" "}
                    and finish Paystack&apos;s own verification there.
                  </li>
                  <li>
                    Go to <b>Settings → API Keys &amp; Webhooks</b>.
                  </li>
                  <li>Copy your <b>Public key</b> and <b>Secret key</b> and paste them here.</li>
                </ol>
                {!status.liveKeysAllowed && (
                  <p className="m-0 mb-3 rounded-lg bg-[#FFF1CC] px-3 py-2 text-xs text-[#6B4E00]">
                    RentaFlow is in <b>test mode</b> for now: use your Paystack <b>TEST</b> keys (they start with pk_test_ and sk_test_). No real money moves in test mode.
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
                    Your secret key is checked with Paystack, then stored encrypted. Nobody — not your secretary, not RentaFlow staff — can see it again.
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
            <Step n={3} done={false} title="Add this webhook link in Paystack">
              <p className="m-0">
                In Paystack, under <b>Settings → API Keys &amp; Webhooks</b>, paste this into <b>Webhook URL</b> (for the same mode — test or live) and save.
                It lets bank-transfer and USSD payments be recorded even if the tenant closes the page.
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
