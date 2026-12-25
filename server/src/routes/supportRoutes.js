const { Router } = require("express");
const { requireAuth } = require("../middleware/auth");
const c = require("../controllers/supportController");

const router = Router();
// Help must work even when an account is view-only (unpaid), so these use the
// plain login check plus a landlord/secretary check — not requireStaff.
const staff = [requireAuth(), c.staffGuard];
const admin = requireAuth("superadmin");

router.get("/support/threads", staff, c.listMyThreads);
router.post("/support/threads", staff, c.createThread);
router.get("/support/threads/:threadId", staff, c.getMyThread);
router.post("/support/threads/:threadId/messages", staff, c.replyAsStaff);

router.get("/superadmin/support/unread", admin, c.adminUnreadCount);
router.get("/superadmin/support/threads", admin, c.adminListThreads);
router.get("/superadmin/support/threads/:threadId", admin, c.adminGetThread);
router.post("/superadmin/support/threads/:threadId/messages", admin, c.adminReply);
router.post("/superadmin/support/threads/:threadId/status", admin, c.adminSetStatus);

module.exports = router;
