// Master switch for online rent payments (Paystack).
//
//   PAYMENTS_ENABLED      "true" to allow online payments; anything else (or
//                         unset) = off. Off is the default, and on Vercel's free
//                         plan it must stay off.
//   PAYSTACK_SECRET_KEY   sk_test_… (test mode) or sk_live_…
//   PAYSTACK_ALLOW_LIVE   must also be "true" before live keys are accepted, so
//                         a live key can't go into use by accident.
//
// When online payments are off, the Paystack routes answer 404 and the tenant
// never sees "Pay rent online" — the app behaves exactly as with manual
// recording only.

function paymentsEnabled() {
  return String(process.env.PAYMENTS_ENABLED || "").trim().toLowerCase() === "true";
}

function paystackKeyMode() {
  const key = process.env.PAYSTACK_SECRET_KEY || "";
  if (/^sk_test_[A-Za-z0-9]+$/.test(key)) return "test";
  if (/^sk_live_[A-Za-z0-9]+$/.test(key)) return "live";
  return null;
}

function onlinePaymentsReady() {
  if (!paymentsEnabled()) return false;
  const mode = paystackKeyMode();
  if (!mode) return false;
  if (mode === "live" && String(process.env.PAYSTACK_ALLOW_LIVE || "").trim().toLowerCase() !== "true") return false;
  return true;
}

// Route guard: behaves as if the route doesn't exist while payments are off.
function requireOnlinePayments(req, res, next) {
  if (!onlinePaymentsReady()) return res.status(404).json({ success: false, error: "Not found." });
  next();
}

module.exports = { paymentsEnabled, paystackKeyMode, onlinePaymentsReady, requireOnlinePayments };
