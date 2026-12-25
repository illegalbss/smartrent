const { Router } = require("express");
const { listPlans } = require("../controllers/subscriptionPlanController");

const { onlinePaymentsAddonPricing } = require("../services/addonPricing");
const { getSettings } = require("../services/billing");

const router = Router();

// Public — read-only. Used by the landlord signup plan-selector and the
// staff-side "upgrade your plan" prompt when a room/property limit is hit.
router.get("/plans", listPlans);
// Public price of the Online Payments add-on (same as /plans: no secrets).
router.get("/addons/pricing", async (req, res, next) => {
  try {
    const settings = await getSettings();
    res.json({
      success: true,
      data: {
        onlinePayments: onlinePaymentsAddonPricing(settings),
        basic: { currency: "NGN", monthly: settings.basicMonthly, yearly: settings.basicYearly, trialDays: settings.trialDays },
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
