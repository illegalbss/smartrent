const { Router } = require("express");
const { requireAuth } = require("../middleware/auth");
const { getPayoutStatus, connectPaystack, disconnectPaystack, saveRentBank } = require("../controllers/payoutController");

const router = Router();
// Landlord-only: payment keys are too sensitive for secretaries.
const landlordOnly = requireAuth("landlord");

router.get("/landlord/payout", landlordOnly, getPayoutStatus);
router.post("/landlord/payout/paystack", landlordOnly, connectPaystack);
router.delete("/landlord/payout/paystack", landlordOnly, disconnectPaystack);
router.put("/landlord/payout/bank", landlordOnly, saveRentBank);

module.exports = router;
