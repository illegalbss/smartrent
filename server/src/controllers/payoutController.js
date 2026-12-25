const prisma = require("../config/prisma");
const { paystackRequest } = require("../services/paystackClient");
const { onlinePaymentsAddonPricing } = require("../services/addonPricing");
const { addonActive, getSettings } = require("../services/billing");
const { seal } = require("../services/secretBox");
const { paymentsEnabled, liveKeysAllowed, keyMode, PAYSTACK_FIELDS, landlordPaystack } = require("../services/paymentsSwitch");

// Where Paystack should send payment notifications for this landlord. The
// landlord pastes it into their own Paystack dashboard.
function webhookUrlFor(req, landlordId) {
  const base = process.env.PUBLIC_API_URL || `${(req.headers["x-forwarded-proto"] || req.protocol).split(",")[0]}://${req.get("host")}`;
  return `${base.replace(/\/+$/, "")}/api/v1/paystack/webhook/${landlordId}`;
}

// Status for the Online Payments page. Never includes the secret key.
async function getPayoutStatus(req, res, next) {
  try {
    const landlord = await prisma.landlord.findUnique({
      where: { id: req.auth.id },
      select: { ...PAYSTACK_FIELDS, rentBankName: true, rentAccountNumber: true, rentAccountName: true },
    });
    const usable = landlordPaystack(landlord);
    res.json({
      success: true,
      data: {
        addonActive: addonActive(landlord),
        addonPaidUntil: landlord?.addonPaidUntil || null,
        addon: onlinePaymentsAddonPricing(await getSettings()),
        paystackConnected: Boolean(landlord?.paystackPublicKey && landlord?.paystackSecretKeyEnc),
        paystackUsable: Boolean(usable),
        paystackKeyMode: landlord?.paystackKeyMode || null,
        paystackPublicKey: landlord?.paystackPublicKey || null,
        paystackConnectedAt: landlord?.paystackConnectedAt || null,
        webhookUrl: webhookUrlFor(req, req.auth.id),
        rentBank: landlord?.rentAccountNumber
          ? { bankName: landlord.rentBankName, accountNumber: landlord.rentAccountNumber, accountName: landlord.rentAccountName }
          : null,
        onlinePaymentsLive: paymentsEnabled(),
        liveKeysAllowed: liveKeysAllowed(),
      },
    });
  } catch (err) {
    next(err);
  }
}

// Landlord connects their own Paystack account by pasting its API keys. The
// secret key is checked with Paystack, then stored encrypted.
async function connectPaystack(req, res, next) {
  try {
    const landlord = await prisma.landlord.findUnique({ where: { id: req.auth.id }, select: { automaticPaymentsEnabled: true, addonPaidUntil: true } });
    if (!addonActive(landlord)) {
      return res.status(403).json({
        success: false,
        error: "Subscribe to the Online Payments add-on first. Once it's active you can connect your Paystack account.",
        code: "ADDON_NOT_ENABLED",
      });
    }

    const publicKey = String(req.body?.publicKey || "").trim();
    const secretKey = String(req.body?.secretKey || "").trim();
    const pkMode = keyMode(publicKey, "pk");
    const skMode = keyMode(secretKey, "sk");
    if (!pkMode) return res.status(400).json({ success: false, error: "That doesn't look like a Paystack public key (it starts with pk_test_ or pk_live_)." });
    if (!skMode) return res.status(400).json({ success: false, error: "That doesn't look like a Paystack secret key (it starts with sk_test_ or sk_live_)." });
    if (pkMode !== skMode) {
      return res.status(400).json({ success: false, error: "Both keys must be from the same mode — either both test keys or both live keys." });
    }
    if (skMode === "live" && !liveKeysAllowed()) {
      return res.status(400).json({
        success: false,
        error: "Live keys aren't accepted yet — RentaFlow is still in test mode. Use your Paystack TEST keys for now.",
      });
    }

    // Prove the secret key works (and belongs to a real Paystack account).
    const check = await paystackRequest("GET", "/balance", null, { secretKey });
    if (!check.ok) {
      return res.status(400).json({
        success: false,
        error: check.status === 401 ? "Paystack rejected this secret key. Copy it again from Settings → API Keys & Webhooks." : check.error,
      });
    }

    await prisma.landlord.update({
      where: { id: req.auth.id },
      data: {
        paystackPublicKey: publicKey,
        paystackSecretKeyEnc: seal(secretKey),
        paystackKeyMode: skMode,
        paystackConnectedAt: new Date(),
      },
    });
    res.status(201).json({ success: true, data: { paystackConnected: true, paystackKeyMode: skMode, webhookUrl: webhookUrlFor(req, req.auth.id) } });
  } catch (err) {
    next(err);
  }
}

// Removes the stored keys. Tenants stop seeing "Pay rent online" at once.
async function disconnectPaystack(req, res, next) {
  try {
    await prisma.landlord.update({
      where: { id: req.auth.id },
      data: { paystackPublicKey: null, paystackSecretKeyEnc: null, paystackKeyMode: null, paystackConnectedAt: null },
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// The landlord's own bank account, shown to their tenants for paying rent by
// transfer. Works on any plan; send an empty account number to remove it.
async function saveRentBank(req, res, next) {
  try {
    const accountNumber = String(req.body?.accountNumber || "").replace(/\s+/g, "");
    const bankName = String(req.body?.bankName || "").trim().slice(0, 80);
    const accountName = String(req.body?.accountName || "").trim().slice(0, 120);
    if (!accountNumber) {
      await prisma.landlord.update({ where: { id: req.auth.id }, data: { rentBankName: null, rentAccountNumber: null, rentAccountName: null } });
      return res.json({ success: true, data: null });
    }
    if (!/^\d{10}$/.test(accountNumber)) return res.status(400).json({ success: false, error: "The account number must be 10 digits." });
    if (bankName.length < 2) return res.status(400).json({ success: false, error: "Enter the bank name." });
    if (accountName.length < 2) return res.status(400).json({ success: false, error: "Enter the account name." });
    await prisma.landlord.update({ where: { id: req.auth.id }, data: { rentBankName: bankName, rentAccountNumber: accountNumber, rentAccountName: accountName } });
    res.json({ success: true, data: { bankName, accountNumber, accountName } });
  } catch (err) {
    next(err);
  }
}

module.exports = { getPayoutStatus, connectPaystack, disconnectPaystack, saveRentBank };
