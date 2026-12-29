const { Router } = require("express");
const { body } = require("express-validator");
const { requireAuth } = require("../middleware/auth");
const { authLimiter, loginLimiter, signupLimiter } = require("../middleware/rateLimit");
const { signup, login, getProfile, updateProfile, changePassword, listLoginActivity, listStaffActivity } = require("../controllers/landlordAuthController");

const router = Router();

router.post(
  "/auth/landlord/signup",
  authLimiter,
  signupLimiter,
  [
    body("name").trim().notEmpty().withMessage("Name is required."),
    body("email").isEmail().withMessage("A valid email is required."),
    body("password").isLength({ min: 6 }).withMessage("Password must be at least 6 characters."),
  ],
  signup
);

router.post(
  "/auth/landlord/login",
  authLimiter,
  loginLimiter,
  [
    body("email").isEmail().withMessage("A valid email is required."),
    body("password").notEmpty().withMessage("Password is required."),
  ],
  login
);

router.get("/landlord/profile", requireAuth("landlord"), getProfile);
router.put("/landlord/profile", requireAuth("landlord"), updateProfile);
router.get("/landlord/login-activity", requireAuth("landlord"), listLoginActivity);
router.get("/landlord/activity", requireAuth("landlord"), listStaffActivity);
router.post(
  "/auth/landlord/change-password",
  requireAuth("landlord"),
  [
    body("currentPassword").notEmpty().withMessage("Current password is required."),
    body("newPassword").isLength({ min: 6 }).withMessage("New password must be at least 6 characters."),
  ],
  changePassword
);

module.exports = router;
