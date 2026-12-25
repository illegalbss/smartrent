// RentaFlow's own billing: what a landlord pays RentaFlow (not tenants' rent).
//
//  - Until the super admin presses "Start billing" (settings.billingStartedAt),
//    everyone is free and nothing is blocked.
//  - After that, every landlord has a paid-until date (Landlord.nextBillingDate):
//    first a free trial, then extended each time the super admin confirms a
//    bank-transfer payment. Past that date the account is VIEW-ONLY: staff can
//    log in and see everything, but can't add or change anything until paid.
//  - "Deactivated" by the super admin (CANCELED) still blocks login entirely.
//  - The demo account is never billed.
const crypto = require("crypto");
const prisma = require("../config/prisma");

const DAY = 24 * 60 * 60 * 1000;
const DEMO_EMAIL = "demo@example.com";
const ITEMS = ["BASIC", "ADDON"];
const PERIODS = ["MONTH", "YEAR"];

// Settings are read on every write request, so keep a short in-memory copy.
let cache = null;
let cacheAt = 0;

async function getSettings({ fresh = false } = {}) {
  if (!fresh && cache && Date.now() - cacheAt < 60 * 1000) return cache;
  cache = await prisma.platformSettings.upsert({ where: { id: "main" }, update: {}, create: { id: "main" } });
  cacheAt = Date.now();
  return cache;
}

function forgetSettings() {
  cache = null;
}

// Price for one year, or for `months` months at the monthly price.
function priceFor(settings, item, period, months = 1) {
  if (item === "ADDON") return period === "YEAR" ? settings.addonYearly : settings.addonMonthly * months;
  return period === "YEAR" ? settings.basicYearly : settings.basicMonthly * months;
}

// Adds whole months, keeping the day where possible (31 Jan + 1 month = 28/29 Feb).
function addMonths(date, months) {
  const d = new Date(date);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return d;
}

function trialEnd(settings, from = new Date()) {
  return new Date(from.getTime() + settings.trialDays * DAY);
}

// Fields needed from Landlord to work out access.
const ACCESS_FIELDS = { email: true, subscriptionStatus: true, nextBillingDate: true, createdAt: true };

// { state: FREE | TRIAL | ACTIVE | EXPIRED | CANCELED, paidUntil, daysLeft, viewOnly }
function accessState(landlord, settings, now = new Date()) {
  if (!landlord) return { state: "FREE", paidUntil: null, daysLeft: null, viewOnly: false };
  if (landlord.subscriptionStatus === "CANCELED") return { state: "CANCELED", paidUntil: null, daysLeft: null, viewOnly: true };
  if (!settings.billingStartedAt || landlord.email === DEMO_EMAIL) {
    return { state: "FREE", paidUntil: null, daysLeft: null, viewOnly: false };
  }
  // A landlord with no date yet (shouldn't happen) gets a trial from sign-up or billing start, whichever is later.
  const paidUntil =
    landlord.nextBillingDate ||
    trialEnd(settings, new Date(Math.max(new Date(landlord.createdAt || now).getTime(), new Date(settings.billingStartedAt).getTime())));
  const msLeft = new Date(paidUntil).getTime() - now.getTime();
  if (landlord.subscriptionStatus === "EXPIRED" || msLeft <= 0) {
    return { state: "EXPIRED", paidUntil, daysLeft: 0, viewOnly: true };
  }
  return {
    state: landlord.subscriptionStatus === "TRIAL" ? "TRIAL" : "ACTIVE",
    paidUntil,
    daysLeft: Math.ceil(msLeft / DAY),
    viewOnly: false,
  };
}

// The Online Payments add-on is on when switched on AND (no end date, or not ended yet).
function addonActive(landlord, now = new Date()) {
  if (!landlord?.automaticPaymentsEnabled) return false;
  return !landlord.addonPaidUntil || new Date(landlord.addonPaidUntil) > now;
}

// What a new landlord starts with once billing is on.
async function newLandlordBilling() {
  const settings = await getSettings();
  if (!settings.billingStartedAt) return {};
  return { subscriptionStatus: "TRIAL", nextBillingDate: trialEnd(settings) };
}

// The landlord's transfer code, created the first time it's needed.
async function ensureBillingCode(landlordId) {
  const l = await prisma.landlord.findUnique({ where: { id: landlordId }, select: { billingCode: true } });
  if (l?.billingCode) return l.billingCode;
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const bytes = crypto.randomBytes(6);
    const code = "RF-" + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
    try {
      await prisma.landlord.update({ where: { id: landlordId }, data: { billingCode: code } });
      return code;
    } catch (err) {
      if (err.code !== "P2002") throw err; // only retry on a clash
    }
  }
  throw new Error("Could not create a payment code. Try again.");
}

module.exports = {
  DAY,
  DEMO_EMAIL,
  ITEMS,
  PERIODS,
  ACCESS_FIELDS,
  getSettings,
  forgetSettings,
  priceFor,
  addMonths,
  trialEnd,
  accessState,
  addonActive,
  newLandlordBilling,
  ensureBillingCode,
};
