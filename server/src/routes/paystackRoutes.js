const { Router } = require("express");
const { body } = require("express-validator");
const { requireAuth } = require("../middleware/auth");
const { initializePayment, verifyPayment, handleWebhook } = require("../controllers/paystackController");
// PAYMENTS_ENABLED master switch: while off these routes answer 404.
const { requireOnlinePayments } = require("../services/paymentsSwitch");

const router = Router();

router.post("/tenant/payments/paystack/initialize", requireOnlinePayments, requireAuth("tenant"), initializePayment);
router.post(
  "/tenant/payments/paystack/verify",
  requireOnlinePayments,
  requireAuth("tenant"),
  [body("reference").trim().notEmpty().withMessage("A transaction reference is required.")],
  verifyPayment
);

// No auth middleware — each landlord's Paystack account calls its own URL
// directly. The HMAC signature check (with that landlord's secret key)
// inside handleWebhook is what authenticates the request instead.
router.post("/paystack/webhook/:landlordId", requireOnlinePayments, handleWebhook);

module.exports = router;
