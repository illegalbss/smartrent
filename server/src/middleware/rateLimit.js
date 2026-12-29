const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

// NOTE: these limiters keep their counts in the memory of one server
// instance. On Vercel each instance has its own memory and is recycled, so a
// determined attacker spread over many instances gets more tries than the
// numbers below. The reset email limit is also enforced in the database
// (passwordResetController), which holds everywhere.

const TOO_MANY = { success: false, error: "Too many attempts. Please try again later." };

const emailOf = (req) => String((req.body && req.body.email) || "").trim().toLowerCase();

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: "Too many requests. Please try again later." },
});

// General per-IP limit for other auth actions (accept invite, reset password).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT) || 20,
  // Successful logins / invites / resets don't count, so busy offices sharing one
  // internet connection are never locked out by normal use.
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: TOO_MANY,
});

// Logins: 5 failed attempts per 15 minutes for the same IP + email.
// Successful logins don't count, so a normal user is never locked out.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip || "")}|${emailOf(req)}`,
  message: TOO_MANY,
});

// Forgot password: 3 requests per hour per email (any IP).
const forgotPasswordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `forgot|${emailOf(req) || ipKeyGenerator(req.ip || "")}`,
  message: TOO_MANY,
});

// Landlord sign-up: 5 per hour per IP.
const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: TOO_MANY,
});

module.exports = { apiLimiter, authLimiter, loginLimiter, forgotPasswordLimiter, signupLimiter };
