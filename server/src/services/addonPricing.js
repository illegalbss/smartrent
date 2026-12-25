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

// Prices come from the super admin's billing settings when given (see
// services/billing.js), otherwise from the env vars / defaults above.
function onlinePaymentsAddonPricing(settings) {
  return {
    currency: "NGN",
    monthly: positive(settings?.addonMonthly ?? process.env.ADDON_ONLINE_PAYMENTS_MONTHLY, DEFAULTS.monthly),
    yearly: positive(settings?.addonYearly ?? process.env.ADDON_ONLINE_PAYMENTS_YEARLY, DEFAULTS.yearly),
    // Rent settles to the landlord's own Paystack account, which takes its fee.
    feeNote: "Rent goes straight into your own Paystack account. Paystack takes its own fee (about 1.5% + ₦100, at most ₦2,000) from each payment; tenants pay exactly their rent.",
  };
}

module.exports = { onlinePaymentsAddonPricing };
