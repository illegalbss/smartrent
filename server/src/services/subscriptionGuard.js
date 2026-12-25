// Blocks login entirely only when the super admin has deactivated the account.
// An unpaid (expired) account can still log in, view-only — see
// middleware/auth.js's requireStaff and services/billing.js. Applied to both
// landlord and secretary login.
const BLOCKED_STATUSES = ["CANCELED"];

function isSubscriptionBlocked(status) {
  return BLOCKED_STATUSES.includes(status);
}

function subscriptionBlockedMessage(status) {
  return status === "CANCELED"
    ? "This account has been deactivated. Contact support to reactivate it."
    : "Your subscription has expired. Renew your plan to regain access.";
}

module.exports = { isSubscriptionBlocked, subscriptionBlockedMessage };
