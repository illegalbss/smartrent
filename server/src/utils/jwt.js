const jwt = require("jsonwebtoken");

// A login lasts one hour. While someone is actually using the app it swaps
// its token for a fresh one (POST /auth/session/refresh, sent only on real
// taps/typing), so the session only ends after an hour with no use — and the
// server enforces that, whatever the browser does. (JWT_EXPIRES_IN is no
// longer used.)
const SESSION_LIFETIME = "1h";

function signToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: SESSION_LIFETIME });
}

function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

module.exports = { signToken, verifyToken };
