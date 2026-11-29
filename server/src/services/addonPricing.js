// Price of the Online Payments add-on (lets a landlord's tenants pay rent
// online through Paystack). Set to cover the online hosting cost (US$5 a
// month ≈ ₦6,840 at the late-November 2026 official rate) plus Paystack's
// fee and room for naira movement. Change without touching code by setting
// ADDON_ONLINE_PAYMENTS_MONTHLY / ADDON_ONLINE_PAYMENTS_YEARLY (in naira).
const DEFAULTS = { monthly: 7500, yearly: 85000 };

function positive(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
}

function onlinePaymentsAddonPricing() {
  return {
    currency: "NGN",
    monthly: positive(process.env.ADDON_ONLINE_PAYMENTS_MONTHLY, DEFAULTS.monthly),
    yearly: positive(process.env.ADDON_ONLINE_PAYMENTS_YEARLY, DEFAULTS.yearly),
    // The landlord bears Paystack's fee; tenants pay exactly their rent.
    feeNote: "Paystack's fee (1.5% + ₦100, at most ₦2,000) is deducted from each online rent payment before it reaches you. Tenants pay exactly their rent.",
  };
}

module.exports = { onlinePaymentsAddonPricing };
