const crypto = require("crypto");
const prisma = require("../config/prisma");
const { resolveCoverage } = require("../services/paymentDates");
const { paystackRequest } = require("../services/paystackClient");
const { PAYSTACK_FIELDS, landlordPaystack, landlordCanCollectOnline } = require("../services/paymentsSwitch");
const { sendPaymentReceipt } = require("../services/notifyEmail");

// Rent goes straight into the LANDLORD's own Paystack account: every call
// below uses that landlord's keys, never a platform-wide key.
async function paystackFor(landlordId) {
  const landlord = await prisma.landlord.findUnique({ where: { id: landlordId }, select: PAYSTACK_FIELDS });
  return { landlord, keys: landlordPaystack(landlord) };
}
const PAYSTACK_INTERVAL = { MONTHLY: "monthly", QUARTERLY: "quarterly", YEARLY: "annually" };

function toJsonSafe(value) {
  return value ? JSON.parse(JSON.stringify(value)) : undefined;
}

// One Paystack Plan per (amount, frequency) pairing — created on demand the
// first time a tenant opts into recurring billing at that rent/frequency.
// NOTE: unverified against a live Paystack account — built against Paystack's
// documented Plan API shape (see server/README or the session notes on why).
async function getOrCreatePlanCode(amountNaira, rentFrequency, secretKey) {
  const interval = PAYSTACK_INTERVAL[rentFrequency] || "annually";
  const result = await paystackRequest(
    "POST",
    "/plan",
    {
      name: `RentaFlow Rent — ${interval} — NGN${amountNaira}`,
      amount: Math.round(amountNaira * 100),
      interval,
    },
    { secretKey }
  );
  if (!result.ok) return null;
  return result.data.plan_code;
}

// Paystack requires a customer email, but many tenants only have a phone
// number. Those get a stand-in address that encodes their tenant id, so the
// subscription webhook can still map the customer back to the tenant.
const PAYSTACK_PLACEHOLDER_DOMAIN = "tenants.rentaflow.app";

function paystackEmailFor(tenant) {
  return tenant.email || `tenant-${tenant.id}@${PAYSTACK_PLACEHOLDER_DOMAIN}`;
}

async function findTenantByPaystackEmail(rawEmail) {
  const email = rawEmail?.toLowerCase();
  if (!email) return null;
  const placeholder = email.match(new RegExp(`^tenant-([a-z0-9]+)@${PAYSTACK_PLACEHOLDER_DOMAIN.replace(/\./g, "\\.")}$`));
  if (placeholder) return prisma.tenant.findUnique({ where: { id: placeholder[1] } });
  return prisma.tenant.findUnique({ where: { email } });
}

// Tenant starts an online rent payment. We compute the amount from the
// tenant's own room server-side — the client never gets to set the amount.
// A PaystackTransaction row remembers which tenant/room this reference
// belongs to, since neither the client's later verify call nor Paystack's
// webhook carry that context on their own.
async function initializePayment(req, res, next) {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: req.auth.id },
      include: { room: true },
    });
    if (!tenant) return res.status(404).json({ success: false, error: "Tenant not found." });
    if (!tenant.room) {
      return res.status(409).json({ success: false, error: "You are not currently assigned to a room." });
    }

    const { landlord, keys } = await paystackFor(tenant.landlordId);
    if (!landlord?.automaticPaymentsEnabled) {
      return res.status(409).json({
        success: false,
        error: "Online rent payment isn't available for this property. Please pay your landlord directly.",
        code: "ADDON_NOT_ENABLED",
      });
    }
    if (!keys || !landlordCanCollectOnline(landlord)) {
      return res.status(409).json({
        success: false,
        error: "Online rent payment isn't set up for this property yet. Please pay your landlord directly.",
        code: "PAYOUT_NOT_CONFIGURED",
      });
    }

    const reference = `sr_${crypto.randomBytes(12).toString("hex")}`;
    const rentAmountNaira = Number(tenant.room.rentAmount);
    const amountKobo = Math.round(rentAmountNaira * 100);

    await prisma.paystackTransaction.create({
      data: {
        reference,
        tenantId: tenant.id,
        landlordId: tenant.landlordId,
        roomId: tenant.roomId,
        amount: tenant.room.rentAmount,
      },
    });

    // The payment goes to the landlord's own Paystack account; Paystack's fee
    // comes out of what the landlord receives, so the tenant pays exactly
    // their rent. RentaFlow takes no cut.
    let planCode;
    if (req.body?.enableRecurring) {
      planCode = await getOrCreatePlanCode(rentAmountNaira, tenant.room.rentFrequency, keys.secretKey);
    }

    res.json({
      success: true,
      data: {
        reference,
        amount: amountKobo,
        email: paystackEmailFor(tenant),
        publicKey: keys.publicKey,
        testMode: keys.mode === "test",
        ...(planCode && { plan: planCode }),
      },
    });
  } catch (err) {
    next(err);
  }
}

// Verifies a reference directly with Paystack and records the Payment.
// Shared by the client-triggered verify call and the server-side webhook —
// idempotent (a reference already recorded is a no-op) so whichever path
// reaches it first wins and the other becomes harmless.
// `forTenantId` (browser path): a tenant may only confirm their own payment.
// `forLandlordId` (webhook path): only that landlord's own payments, since the
// webhook was authenticated with that landlord's key.
async function finalizePayment(reference, { forTenantId, forLandlordId } = {}) {
  const txnRecord = await prisma.paystackTransaction.findUnique({ where: { reference } });
  if (!txnRecord) return { ok: false, status: 404, error: "Unknown transaction reference." };
  if (forTenantId && txnRecord.tenantId !== forTenantId) return { ok: false, status: 404, error: "Unknown transaction reference." };
  if (forLandlordId && txnRecord.landlordId !== forLandlordId) return { ok: false, status: 404, error: "Unknown transaction reference." };

  // Already recorded (by the webhook or an earlier confirm): never record twice.
  const existing = await prisma.payment.findUnique({ where: { paystackReference: reference } });
  if (existing) return { ok: true, payment: existing };

  // Verify with the landlord's own Paystack account — the one that was paid.
  const { keys } = await paystackFor(txnRecord.landlordId);
  if (!keys) return { ok: false, status: 409, error: "Your landlord's Paystack account isn't connected, so this payment can't be confirmed yet. Please contact your landlord." };
  const verified = await paystackRequest("GET", `/transaction/verify/${encodeURIComponent(reference)}`, null, { secretKey: keys.secretKey });
  if (!verified.ok) {
    return { ok: false, status: 502, error: verified.error || "Unable to verify transaction with Paystack." };
  }

  const txn = verified.data;
  if (txn.status !== "success") {
    return { ok: false, status: 402, error: `Payment was not successful (status: ${txn.status}).` };
  }

  // Trust nothing from the browser or the webhook body: the transaction
  // Paystack reports must be exactly the one this server created — same
  // reference, Naira, and the exact amount we asked for (in kobo).
  const expectedKobo = Math.round(Number(txnRecord.amount) * 100);
  if (txn.reference !== reference || String(txn.currency || "").toUpperCase() !== "NGN" || Number(txn.amount) !== expectedKobo) {
    console.error(
      `Paystack payment NOT recorded — mismatch for ${reference}: got ${txn.currency} ${txn.amount} (ref ${txn.reference}), expected NGN ${expectedKobo}.`
    );
    return { ok: false, status: 409, error: "This payment doesn't match the amount requested, so it wasn't recorded. Please contact your landlord." };
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: txnRecord.tenantId },
    include: { room: { select: { rentFrequency: true } } },
  });
  if (!tenant) return { ok: false, status: 404, error: "Tenant not found." };

  const amount = expectedKobo / 100;
  const datePaid = txn.paid_at ? new Date(txn.paid_at) : new Date();
  const coverage = resolveCoverage({ datePaid, rentFrequency: tenant.room?.rentFrequency });
  let payment;
  try {
    payment = await prisma.payment.create({
    data: {
      landlordId: txnRecord.landlordId,
      tenantId: txnRecord.tenantId,
      roomId: txnRecord.roomId,
      amount,
      datePaid,
      coverageStart: coverage.coverageStart,
      coverageEnd: coverage.coverageEnd,
      status: "PAID",
      source: "PAYSTACK",
      paystackReference: reference,
      // No per-transaction platform fee under the flat-annual-license model.
      notes: "Paid online via Paystack",
      createdById: txnRecord.tenantId,
      createdByRole: "TENANT",
    },
  });
  } catch (err) {
    // Webhook and browser confirm arriving at the same instant: the unique
    // paystackReference stops the second insert — return the first one.
    if (err.code === "P2002") {
      const first = await prisma.payment.findUnique({ where: { paystackReference: reference } });
      if (first) return { ok: true, payment: first };
    }
    throw err;
  }

  await prisma.paymentAuditLog.create({
    data: {
      paymentId: payment.id,
      landlordId: txnRecord.landlordId,
      action: "CREATED",
      performedById: txnRecord.tenantId,
      performedByRole: "TENANT",
      performedByName: tenant.name,
      newData: toJsonSafe(payment),
    },
  });

  await prisma.paystackTransaction.update({ where: { id: txnRecord.id }, data: { consumedAt: new Date() } });
  // Only the request that actually created the payment gets here, so one receipt per payment.
  sendPaymentReceipt(payment);

  // A recurring-billing transaction attaches subscription details to the
  // charge itself, in addition to the separate subscription.create webhook
  // handled below — capture it here too in case that event is delayed/missed.
  if (txn.plan_object?.plan_code || txn.plan) {
    await prisma.tenantSubscription
      .upsert({
        where: { tenantId: tenant.id },
        create: {
          tenantId: tenant.id,
          subscriptionCode: txn.subscription_code || `pending_${txn.id}`,
          nextChargeDate: null,
          status: "ACTIVE",
        },
        update: { status: "ACTIVE" },
      })
      .catch(() => {});
  }

  return { ok: true, payment };
}

// Client-triggered path: fires right after Paystack's popup reports success
// in the browser. Works great for card payments (instant).
async function verifyPayment(req, res, next) {
  try {
    const { reference } = req.body;
    if (!reference) return res.status(400).json({ success: false, error: "A transaction reference is required." });

    const result = await finalizePayment(reference, { forTenantId: req.auth.id });
    if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
    res.status(201).json({ success: true, data: result.payment });
  } catch (err) {
    next(err);
  }
}

async function handleSubscriptionEvent(event, landlordId) {
  const data = event.data;
  if (!data) return;

  if (event.event === "subscription.create") {
    const tenant = await findTenantByPaystackEmail(data.customer?.email);
    // Only this landlord's tenants: the event was signed with their key.
    if (!tenant || tenant.landlordId !== landlordId) return;
    await prisma.tenantSubscription.upsert({
      where: { tenantId: tenant.id },
      create: {
        tenantId: tenant.id,
        subscriptionCode: data.subscription_code,
        emailToken: data.email_token || null,
        nextChargeDate: data.next_payment_date ? new Date(data.next_payment_date) : null,
        status: "ACTIVE",
      },
      update: {
        subscriptionCode: data.subscription_code,
        emailToken: data.email_token || null,
        nextChargeDate: data.next_payment_date ? new Date(data.next_payment_date) : null,
        status: "ACTIVE",
      },
    });
  }

  if (event.event === "subscription.disable" || event.event === "subscription.not_renew") {
    const sub = await prisma.tenantSubscription.findUnique({ where: { subscriptionCode: data.subscription_code }, include: { tenant: { select: { landlordId: true } } } });
    if (sub && sub.tenant.landlordId === landlordId) await prisma.tenantSubscription.update({ where: { id: sub.id }, data: { status: "DISABLED" } });
  }

  if (event.event === "invoice.payment_failed") {
    const subCode = data.subscription?.subscription_code;
    if (!subCode) return;
    const sub = await prisma.tenantSubscription.findUnique({ where: { subscriptionCode: subCode }, include: { tenant: { select: { landlordId: true } } } });
    if (sub && sub.tenant.landlordId === landlordId) await prisma.tenantSubscription.update({ where: { id: sub.id }, data: { status: "ATTENTION" } });
  }
}

// Server-triggered path: Paystack calls this directly whenever a transaction
// completes, independent of whether the tenant's browser is still open.
// This is what makes delayed methods (bank transfer, USSD) reliable — a
// tenant can close the tab right after getting their transfer details and
// the payment still lands here once they actually pay. Also handles
// recurring-subscription lifecycle events (create/disable/failed charge).
// Each landlord's Paystack account calls its own URL:
// /paystack/webhook/<landlordId> — checked with that landlord's secret key.
async function handleWebhook(req, res) {
  try {
    const landlordId = String(req.params.landlordId || "");
    const signature = req.headers["x-paystack-signature"];
    if (!landlordId || !signature || !req.rawBody) {
      return res.sendStatus(401);
    }
    const { keys } = await paystackFor(landlordId);
    if (!keys) return res.sendStatus(401);

    // Paystack signs the exact request bytes with the account's secret key
    // (HMAC-SHA512). Constant-time comparison so it can't be probed by timing.
    const expected = Buffer.from(crypto.createHmac("sha512", keys.secretKey).update(req.rawBody).digest("hex"), "utf8");
    const given = Buffer.from(String(signature), "utf8");
    if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
      return res.sendStatus(401);
    }

    const event = req.body;
    if (event.event === "charge.success" && event.data?.reference) {
      const result = await finalizePayment(event.data.reference, { forLandlordId: landlordId });
      if (!result.ok) console.error("Webhook payment finalize failed:", result.error);
    } else if (event.event?.startsWith("subscription.") || event.event === "invoice.payment_failed") {
      await handleSubscriptionEvent(event, landlordId).catch((err) => console.error("Webhook subscription handling failed:", err));
    }
    res.sendStatus(200);
  } catch (err) {
    console.error("Paystack webhook error:", err);
    // Acknowledge anyway so Paystack doesn't retry-storm — the error above is
    // what to check if a payment seems to be missing.
    res.sendStatus(200);
  }
}

module.exports = { initializePayment, verifyPayment, handleWebhook };
