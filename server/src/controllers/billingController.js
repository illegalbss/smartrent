// Landlords paying RentaFlow by bank transfer, and the super admin confirming.
// See services/billing.js for the rules (trial, paid-until, view-only).
const prisma = require("../config/prisma");
const storage = require("../services/storage");
const { sendMail, isMailerConfigured } = require("../services/mailer");
const { renderBillingReport } = require("../services/documents");
const {
  ITEMS,
  PERIODS,
  ACCESS_FIELDS,
  DAY,
  DEMO_EMAIL,
  getSettings,
  forgetSettings,
  priceFor,
  addMonths,
  trialEnd,
  accessState,
  addonActive,
  ensureBillingCode,
} = require("../services/billing");

const ITEM_TEXT = { BASIC: "Manual plan", ADDON: "Online plan" };
const periodText = (p) => (p.period === "YEAR" ? "1 year" : p.months > 1 ? `${p.months} months` : "1 month");
const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAX_PENDING = 3;

const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const dateText = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" }) : "—");
const webUrl = () => (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/+$/, "");

function bankDetails(settings) {
  if (!settings.accountNumber) return null;
  return { bankName: settings.bankName, accountNumber: settings.accountNumber, accountName: settings.accountName };
}

function prices(settings) {
  return {
    BASIC: { MONTH: settings.basicMonthly, YEAR: settings.basicYearly },
    ADDON: { MONTH: settings.addonMonthly, YEAR: settings.addonYearly },
  };
}

// Email never blocks the action itself: a failed email is only logged.
async function tryMail(message) {
  if (!message.to || !isMailerConfigured()) return false;
  try {
    await Promise.race([sendMail(message), new Promise((_, reject) => setTimeout(() => reject(new Error("mail timeout")), 8000))]);
    return true;
  } catch (err) {
    console.error("Billing email failed:", err.message);
    return false;
  }
}

async function adminRecipients(settings) {
  if (settings.notifyEmail) return settings.notifyEmail;
  const admins = await prisma.superAdmin.findMany({ select: { email: true } });
  return admins.map((a) => a.email).join(", ");
}

function publicPayment(p) {
  return {
    id: p.id,
    item: p.item,
    period: p.period,
    months: p.months,
    amountDue: Number(p.amountDue),
    amountPaid: Number(p.amountPaid),
    paidOn: p.paidOn,
    senderName: p.senderName,
    note: p.note,
    hasReceipt: Boolean(p.receiptUrl),
    status: p.status,
    reviewNote: p.reviewNote,
    reviewedAt: p.reviewedAt,
    coversFrom: p.coversFrom,
    coversUntil: p.coversUntil,
    createdAt: p.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Landlord / secretary side

// GET /billing/status — what the landlord's plan looks like and how to pay.
async function getBillingStatus(req, res, next) {
  try {
    const settings = await getSettings();
    const landlord = await prisma.landlord.findUnique({
      where: { id: req.landlordId },
      select: { ...ACCESS_FIELDS, automaticPaymentsEnabled: true, addonPaidUntil: true },
    });
    const access = accessState(landlord, settings);
    const isLandlord = req.auth.role === "landlord";
    const data = {
      ...access,
      billingStarted: Boolean(settings.billingStartedAt),
      isDemo: landlord?.email === DEMO_EMAIL,
      addonActive: addonActive(landlord),
      addonPaidUntil: landlord?.addonPaidUntil || null,
    };
    if (isLandlord) {
      const payments = await prisma.planPayment.findMany({ where: { landlordId: req.landlordId }, orderBy: { createdAt: "desc" }, take: 30 });
      Object.assign(data, {
        prices: prices(settings),
        trialDays: settings.trialDays,
        bank: bankDetails(settings),
        billingCode: await ensureBillingCode(req.landlordId),
        payments: payments.map(publicPayment),
      });
    }
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// POST /billing/payments — "I've paid": the landlord reports a bank transfer.
async function submitPlanPayment(req, res, next) {
  try {
    const settings = await getSettings();
    if (!bankDetails(settings)) {
      return res.status(400).json({ success: false, error: "RentaFlow hasn't added its bank details yet. Please try again later." });
    }
    const item = String(req.body.item || "").toUpperCase();
    const period = String(req.body.period || "").toUpperCase();
    if (!ITEMS.includes(item) || !PERIODS.includes(period)) {
      return res.status(400).json({ success: false, error: "Choose what you're paying for." });
    }
    const months = period === "YEAR" ? 12 : Math.round(Number(req.body.months || 1));
    if (period === "MONTH" && (!Number.isInteger(months) || months < 1 || months > 11)) {
      return res.status(400).json({ success: false, error: "Choose 1 to 11 months, or 1 year." });
    }
    const amountPaid = Number(String(req.body.amountPaid || "").replace(/[,\s₦]/g, ""));
    if (!Number.isFinite(amountPaid) || amountPaid <= 0 || amountPaid > 10000000) {
      return res.status(400).json({ success: false, error: "Enter the amount you sent." });
    }
    const paidOn = new Date(req.body.paidOn);
    const now = Date.now();
    if (Number.isNaN(paidOn.getTime()) || paidOn.getTime() > now + DAY || paidOn.getTime() < now - 366 * DAY) {
      return res.status(400).json({ success: false, error: "Enter the date you made the transfer." });
    }
    const senderName = String(req.body.senderName || "").trim();
    if (senderName.length < 2 || senderName.length > 100) {
      return res.status(400).json({ success: false, error: "Enter the name on the account you sent the money from." });
    }
    const note = String(req.body.note || "").trim().slice(0, 300) || null;

    if (req.file && !RECEIPT_TYPES.includes(req.file.mimetype)) {
      return res.status(400).json({ success: false, error: "The receipt must be a photo (JPG, PNG) or a PDF." });
    }
    const pending = await prisma.planPayment.count({ where: { landlordId: req.landlordId, status: "PENDING" } });
    if (pending >= MAX_PENDING) {
      return res.status(429).json({ success: false, error: "You already have payments waiting to be confirmed. Please wait for RentaFlow to check them." });
    }

    const receiptUrl = req.file
      ? await storage.saveBuffer(`billing/${req.landlordId}`, req.file.originalname, req.file.buffer, req.file.mimetype)
      : null;
    const amountDue = priceFor(settings, item, period, months);
    const payment = await prisma.planPayment.create({
      data: { landlordId: req.landlordId, item, period, months, amountDue, amountPaid, paidOn, senderName, note, receiptUrl },
      include: { landlord: { select: { name: true, email: true, billingCode: true } } },
    });

    await tryMail({
      to: await adminRecipients(settings),
      subject: `RentaFlow payment to confirm: ${payment.landlord.name} — ${naira(amountPaid)}`,
      text: [
        `${payment.landlord.name} says they have paid.`,
        "",
        `For: ${ITEM_TEXT[item]} (${periodText(payment)}) — price ${naira(amountDue)}`,
        `Amount sent: ${naira(amountPaid)}${amountPaid < amountDue ? "  (LESS than the price)" : ""}`,
        `Date sent: ${dateText(paidOn)}`,
        `Sender name: ${senderName}`,
        `Payment code: ${payment.landlord.billingCode || "—"}`,
        note ? `Note: ${note}` : null,
        receiptUrl ? "A receipt is attached on the super admin page." : "No receipt uploaded.",
        "",
        `Check your bank, then confirm or reject it here: ${webUrl()}/admin  (Billing → Payments to confirm)`,
      ]
        .filter((l) => l !== null)
        .join("\n"),
    });

    res.status(201).json({ success: true, data: publicPayment(payment) });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Super admin side

async function getBillingSettings(req, res, next) {
  try {
    const settings = await getSettings({ fresh: true });
    const pending = await prisma.planPayment.count({ where: { status: "PENDING" } });
    res.json({ success: true, data: { ...settings, pendingCount: pending, mailerConfigured: isMailerConfigured() } });
  } catch (err) {
    next(err);
  }
}

async function updateBillingSettings(req, res, next) {
  try {
    const b = req.body || {};
    const data = {};
    const text = (v, max) => {
      const s = String(v ?? "").trim();
      return s ? s.slice(0, max) : null;
    };
    if (b.bankName !== undefined) data.bankName = text(b.bankName, 80);
    if (b.accountName !== undefined) data.accountName = text(b.accountName, 120);
    if (b.accountNumber !== undefined) {
      const n = String(b.accountNumber ?? "").replace(/\s+/g, "");
      if (n && !/^\d{10}$/.test(n)) return res.status(400).json({ success: false, error: "The account number must be 10 digits." });
      data.accountNumber = n || null;
    }
    if (b.notifyEmail !== undefined) {
      const e = text(b.notifyEmail, 200);
      if (e && !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(e)) return res.status(400).json({ success: false, error: "Enter one valid email address for payment alerts." });
      data.notifyEmail = e ? e.toLowerCase() : null;
    }
    for (const key of ["basicMonthly", "basicYearly", "addonMonthly", "addonYearly"]) {
      if (b[key] === undefined) continue;
      const n = Math.round(Number(b[key]));
      if (!Number.isFinite(n) || n < 100 || n > 10000000) return res.status(400).json({ success: false, error: "Prices must be between ₦100 and ₦10,000,000." });
      data[key] = n;
    }
    if (b.trialDays !== undefined) {
      const n = Math.round(Number(b.trialDays));
      if (!Number.isFinite(n) || n < 0 || n > 365) return res.status(400).json({ success: false, error: "The free trial must be between 0 and 365 days." });
      data.trialDays = n;
    }
    await getSettings({ fresh: true }); // make sure the row exists
    const settings = await prisma.platformSettings.update({ where: { id: "main" }, data });
    forgetSettings();
    res.json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
}

// POST /superadmin/billing/start — switches billing on. Every existing
// landlord (not deactivated, not demo) gets a fresh free trial from today.
async function startBilling(req, res, next) {
  try {
    const settings = await getSettings({ fresh: true });
    if (settings.billingStartedAt) return res.status(409).json({ success: false, error: "Billing has already started." });
    if (!bankDetails(settings)) return res.status(400).json({ success: false, error: "Add your bank details first, so landlords know where to pay." });
    const now = new Date();
    const until = trialEnd(settings, now);
    const [, updated] = await prisma.$transaction([
      prisma.platformSettings.update({ where: { id: "main" }, data: { billingStartedAt: now } }),
      prisma.landlord.updateMany({
        where: { subscriptionStatus: { not: "CANCELED" }, email: { not: DEMO_EMAIL } },
        data: { subscriptionStatus: "TRIAL", nextBillingDate: until },
      }),
    ]);
    forgetSettings();
    res.json({ success: true, data: { billingStartedAt: now, trialUntil: until, landlordsOnTrial: updated.count } });
  } catch (err) {
    next(err);
  }
}

// Month "YYYY-MM" or year "YYYY" (Lagos time) → date range for paidOn.
function periodRange(query) {
  const month = /^(\d{4})-(\d{2})$/.exec(query.month || "");
  const year = /^(\d{4})$/.exec(query.year || "");
  // Lagos is UTC+1 all year.
  if (month) {
    const y = Number(month[1]);
    const m = Number(month[2]) - 1;
    return { from: new Date(Date.UTC(y, m, 1) - 3600 * 1000), to: new Date(Date.UTC(y, m + 1, 1) - 3600 * 1000), label: new Date(Date.UTC(y, m, 15)).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) };
  }
  if (year) {
    const y = Number(year[1]);
    return { from: new Date(Date.UTC(y, 0, 1) - 3600 * 1000), to: new Date(Date.UTC(y + 1, 0, 1) - 3600 * 1000), label: String(y) };
  }
  return null;
}

async function findPayments(query) {
  const where = {};
  if (["PENDING", "CONFIRMED", "REJECTED"].includes(query.status)) where.status = query.status;
  const range = periodRange(query);
  if (range) where.paidOn = { gte: range.from, lt: range.to };
  const payments = await prisma.planPayment.findMany({
    where,
    orderBy: [{ status: "asc" }, { paidOn: "desc" }],
    take: 1000,
    include: { landlord: { select: { id: true, name: true, email: true, billingCode: true } } },
  });
  return { payments, range };
}

async function listPlanPayments(req, res, next) {
  try {
    const { payments } = await findPayments(req.query);
    res.json({ success: true, data: payments.map((p) => ({ ...publicPayment(p), landlord: p.landlord })) });
  } catch (err) {
    next(err);
  }
}

async function confirmPlanPayment(req, res, next) {
  try {
    const payment = await prisma.planPayment.findUnique({ where: { id: req.params.paymentId }, include: { landlord: true } });
    if (!payment) return res.status(404).json({ success: false, error: "Payment not found." });
    if (payment.status !== "PENDING") return res.status(409).json({ success: false, error: "This payment has already been checked." });

    const now = new Date();
    const months = payment.period === "YEAR" ? 12 : payment.months || 1;
    const l = payment.landlord;
    // Extends from the current end date if still running, so no paid or trial days are lost.
    // The Online plan includes everything in the Manual plan, so it also keeps the account open.
    const current = payment.item === "ADDON" ? l.addonPaidUntil : l.nextBillingDate;
    const from = current && new Date(current) > now ? new Date(current) : now;
    const until = addMonths(from, months);
    const accountUntil = l.nextBillingDate && new Date(l.nextBillingDate) > until ? new Date(l.nextBillingDate) : until;
    const landlordData =
      payment.item === "ADDON"
        ? { automaticPaymentsEnabled: true, addonPaidUntil: until, subscriptionStatus: "ACTIVE", nextBillingDate: accountUntil }
        : { subscriptionStatus: "ACTIVE", nextBillingDate: until };

    const result = await prisma.$transaction(async (tx) => {
      // Only one confirm can win, even if the button is pressed twice.
      const claimed = await tx.planPayment.updateMany({
        where: { id: payment.id, status: "PENDING" },
        data: { status: "CONFIRMED", reviewedAt: now, coversFrom: from, coversUntil: until, reviewNote: String(req.body?.note || "").trim().slice(0, 300) || null },
      });
      if (claimed.count !== 1) return null;
      await tx.landlord.update({ where: { id: l.id }, data: landlordData });
      // Keeps the existing Revenue / Transactions views in step.
      await tx.billingTransaction.create({
        data: { landlordId: l.id, amount: payment.amountPaid, status: "SUCCESS", paystackReference: `BANK-${payment.id}` },
      });
      return true;
    });
    if (!result) return res.status(409).json({ success: false, error: "This payment has already been checked." });

    await tryMail({
      to: l.email,
      subject: "Your RentaFlow payment is confirmed",
      text: [
        `Hello ${l.name},`,
        "",
        `We've received your payment of ${naira(payment.amountPaid)} for the ${ITEM_TEXT[payment.item]} (${periodText(payment)}).`,
        `It is now paid until ${dateText(until)}.`,
        "Your account is fully open — you can add and change records.",
        payment.item === "ADDON"
          ? "Next step: connect your own Paystack account under Receiving Rent in your RentaFlow menu, so tenants can pay you online."
          : null,
        "",
        `Open RentaFlow: ${webUrl()}/login`,
        "",
        "Thank you,",
        "RentaFlow",
      ]
        .filter((line) => line !== null)
        .join("\n"),
    });

    res.json({ success: true, data: { coversFrom: from, coversUntil: until } });
  } catch (err) {
    next(err);
  }
}

async function rejectPlanPayment(req, res, next) {
  try {
    const reason = String(req.body?.reason || "").trim().slice(0, 300);
    if (reason.length < 3) return res.status(400).json({ success: false, error: "Say why, so the landlord knows what to fix." });
    const payment = await prisma.planPayment.findUnique({ where: { id: req.params.paymentId }, include: { landlord: { select: { name: true, email: true } } } });
    if (!payment) return res.status(404).json({ success: false, error: "Payment not found." });
    const claimed = await prisma.planPayment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: { status: "REJECTED", reviewedAt: new Date(), reviewNote: reason },
    });
    if (claimed.count !== 1) return res.status(409).json({ success: false, error: "This payment has already been checked." });

    await tryMail({
      to: payment.landlord.email,
      subject: "We couldn't confirm your RentaFlow payment",
      text: [
        `Hello ${payment.landlord.name},`,
        "",
        `We couldn't confirm the payment of ${naira(payment.amountPaid)} you reported on ${dateText(payment.createdAt)}.`,
        `Reason: ${reason}`,
        "",
        `You can report it again from Subscription in your RentaFlow menu: ${webUrl()}/dashboard/staff/subscription`,
        "",
        "RentaFlow",
      ].join("\n"),
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

async function downloadPlanReceipt(req, res, next) {
  try {
    const payment = await prisma.planPayment.findUnique({ where: { id: req.params.paymentId }, select: { receiptUrl: true } });
    if (!payment?.receiptUrl) return res.status(404).json({ success: false, error: "No receipt for this payment." });
    const file = await storage.getFile(payment.receiptUrl);
    res.setHeader("Content-Type", file.contentType || "application/octet-stream");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(file.buffer);
  } catch (err) {
    next(err);
  }
}

// GET /superadmin/billing/report?month=YYYY-MM (or ?year=YYYY) — PDF.
async function downloadBillingReport(req, res, next) {
  try {
    const { payments, range } = await findPayments({ month: req.query.month, year: req.query.year });
    const periodLabel = range ? range.label : "All time";
    const pdf = await renderBillingReport({ payments, periodLabel });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="RentaFlow payments ${periodLabel.replace(/[^\w -]/g, "")}.pdf"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getBillingStatus,
  submitPlanPayment,
  getBillingSettings,
  updateBillingSettings,
  startBilling,
  listPlanPayments,
  confirmPlanPayment,
  rejectPlanPayment,
  downloadPlanReceipt,
  downloadBillingReport,
};
