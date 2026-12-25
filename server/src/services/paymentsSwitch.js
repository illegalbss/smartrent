// Online rent payments: who can use them.
//
//   PAYMENTS_ENABLED     "true" turns online payments on for the whole
//                        platform; anything else (or unset) = off. Off is the
//                        default. When off, the Paystack routes answer 404 and
//                        no tenant ever sees "Pay rent online".
//   PAYSTACK_ALLOW_LIVE  must also be "true" before any landlord's LIVE keys
//                        (sk_live_/pk_live_) are accepted or used — so real
//                        money can't start moving by accident. Test keys work
//                        without it.
//
// A tenant can pay online only when ALL of these hold for their landlord:
//   1. payments are on (above),
//   2. the landlord has the Online Payments add-on (automaticPaymentsEnabled,
//      switched on by the super admin once the landlord has paid for it),
//   3. the landlord has connected their own Paystack account (and, for live
//      keys, PAYSTACK_ALLOW_LIVE is on).
const { open } = require("./secretBox");
const { addonActive } = require("./billing");

const isTrue = (v) => String(v || "").trim().toLowerCase() === "true";

function paymentsEnabled() {
  return isTrue(process.env.PAYMENTS_ENABLED);
}
function liveKeysAllowed() {
  return isTrue(process.env.PAYSTACK_ALLOW_LIVE);
}
// Kept for older callers: the platform switch is the only global condition now.
function onlinePaymentsReady() {
  return paymentsEnabled();
}

// "test" | "live" | null, from a Paystack key's prefix.
function keyMode(key, kind) {
  const m = new RegExp(`^${kind}_(test|live)_[A-Za-z0-9]{10,}$`).exec(String(key || "").trim());
  return m ? m[1] : null;
}

// Fields to select from Landlord to work out their Paystack connection.
const PAYSTACK_FIELDS = {
  automaticPaymentsEnabled: true,
  addonPaidUntil: true,
  paystackPublicKey: true,
  paystackSecretKeyEnc: true,
  paystackKeyMode: true,
  paystackConnectedAt: true,
};

// The landlord's usable Paystack keys, or null if not connected / not usable
// (unreadable key, or live keys while live mode isn't allowed).
function landlordPaystack(landlord) {
  if (!landlord?.paystackPublicKey || !landlord?.paystackSecretKeyEnc) return null;
  const secretKey = open(landlord.paystackSecretKeyEnc);
  if (!secretKey) return null;
  const mode = keyMode(secretKey, "sk");
  if (!mode || mode !== keyMode(landlord.paystackPublicKey, "pk")) return null;
  if (mode === "live" && !liveKeysAllowed()) return null;
  return { publicKey: landlord.paystackPublicKey, secretKey, mode };
}

// Can this landlord's tenants pay online right now?
function landlordCanCollectOnline(landlord) {
  return paymentsEnabled() && addonActive(landlord) && Boolean(landlordPaystack(landlord));
}

// Route guard: behaves as if the route doesn't exist while payments are off.
function requireOnlinePayments(req, res, next) {
  if (!paymentsEnabled()) return res.status(404).json({ success: false, error: "Not found." });
  next();
}

module.exports = {
  paymentsEnabled,
  liveKeysAllowed,
  onlinePaymentsReady,
  keyMode,
  PAYSTACK_FIELDS,
  landlordPaystack,
  landlordCanCollectOnline,
  requireOnlinePayments,
};
