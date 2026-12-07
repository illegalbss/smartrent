const rateLimit = require("express-rate-limit");

// On Cloudflare Workers (RUNTIME=cloudflare, set in wrangler.jsonc) the
// in-memory limiter can't run: it starts a timer while the Worker loads,
// which Workers forbid, and each Worker copy would keep its own count anyway.
// There, login/API rate limiting is done by Cloudflare's own Rate Limiting
// rules (see docs/CLOUDFLARE_SWITCH.md), so these become pass-throughs.
const onWorkers = process.env.RUNTIME === "cloudflare";
const passThrough = (req, res, next) => next();

const apiLimiter = onWorkers
  ? passThrough
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
      message: { success: false, error: "Too many requests. Please try again later." },
    });

const authLimiter = onWorkers
  ? passThrough
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: Number(process.env.AUTH_RATE_LIMIT) || 20,
      standardHeaders: true,
      legacyHeaders: false,
      message: { success: false, error: "Too many attempts. Please try again later." },
    });

module.exports = { apiLimiter, authLimiter };
