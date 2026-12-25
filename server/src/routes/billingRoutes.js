const { Router } = require("express");
const multer = require("multer");
const { requireAuth, requireStaff } = require("../middleware/auth");
const {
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
} = require("../controllers/billingController");

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const admin = requireAuth("superadmin");
// Paying must still work while the account is view-only, so this uses the
// plain landlord check (not requireStaff, which blocks changes when unpaid).
const landlordOnly = requireAuth("landlord");
const asLandlord = (req, res, next) => {
  req.landlordId = req.auth.id;
  next();
};

router.get("/billing/status", requireStaff(), getBillingStatus);
router.post("/billing/payments", landlordOnly, asLandlord, upload.single("file"), submitPlanPayment);

router.get("/superadmin/billing/settings", admin, getBillingSettings);
router.put("/superadmin/billing/settings", admin, updateBillingSettings);
router.post("/superadmin/billing/start", admin, startBilling);
router.get("/superadmin/billing/payments", admin, listPlanPayments);
router.post("/superadmin/billing/payments/:paymentId/confirm", admin, confirmPlanPayment);
router.post("/superadmin/billing/payments/:paymentId/reject", admin, rejectPlanPayment);
router.get("/superadmin/billing/payments/:paymentId/receipt", admin, downloadPlanReceipt);
router.get("/superadmin/billing/report", admin, downloadBillingReport);

module.exports = router;
