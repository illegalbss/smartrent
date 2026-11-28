const { Router } = require("express");
const { requireStaff } = require("../middleware/auth");
const { getAccounts, downloadAccountsReport } = require("../controllers/accountsController");

const router = Router();

// Property accounts, stores account and the general account (staff only;
// every query is limited to the signed-in landlord's own records).
router.get("/accounts", requireStaff(), getAccounts);
router.get("/accounts/report", requireStaff(), downloadAccountsReport);

module.exports = router;
