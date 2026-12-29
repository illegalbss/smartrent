const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { validationResult } = require("express-validator");
const prisma = require("../config/prisma");
const { sendEmail, isEmailConfigured, missingEmailSettings, escapeHtml } = require("../utils/mailer");
const { forgetSessionCutoff } = require("../middleware/auth");

// Reset links: a random token (crypto.randomBytes(32)) goes in the email;
// only its SHA-256 hash is stored (password_reset_tokens). A link lasts
// 30 minutes, works once, and asking again replaces any older link.
const RESET_MINUTES = 30;
// Emails actually sent per address per hour (checked in the database, so it
// holds across all Vercel instances). Extra requests get the same reply.
const MAX_EMAILS_PER_HOUR = 3;

const GENERIC_MESSAGE = "If that email is registered, a reset link has been sent.";

const MODELS = {
  landlord: { model: () => prisma.landlord, label: "Landlord" },
  secretary: { model: () => prisma.secretary, label: "Secretary" },
  tenant: { model: () => prisma.tenant, label: "Tenant" },
};

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

function frontendUrl() {
  return (process.env.FRONTEND_URL || process.env.CLIENT_URL || "http://localhost:3000").replace(/\/+$/, "");
}

// Prisma "table does not exist" — the password_reset_tokens SQL has not been run yet.
const isMissingTable = (err) =>
  Boolean(err) && (err.code === "P2021" || (/password_reset_tokens/.test(String(err.message)) && /does not exist/.test(String(err.message))));

async function findAccounts(email) {
  const where = { email: email.toLowerCase() };
  const found = await Promise.all(
    Object.entries(MODELS).map(async ([role, { model }]) => {
      const account = await model().findUnique({ where });
      // Secretaries/tenants who never accepted their invite have no password
      // yet — they need the invite link, not a reset.
      return account?.passwordHash ? { role, account } : null;
    })
  );
  return found.filter(Boolean);
}

function resetEmail(name, links) {
  const hasMany = links.length > 1;
  const text = [
    `Hi ${name},`,
    "",
    "We received a request to reset your RentaFlow password.",
    hasMany
      ? "Your email is linked to more than one account. Use the link for the account you want to reset:"
      : "Use the link below to set a new password:",
    "",
    ...links.map((l) => (hasMany ? `${l.label}: ${l.url}` : l.url)),
    "",
    `This link expires in ${RESET_MINUTES} minutes and can be used once.`,
    "If you didn't ask for this, you can ignore this email. Your password won't change.",
    "",
    "RentaFlow",
  ].join("\n");

  const buttons = links
    .map(
      (l) =>
        `<p style="margin:18px 0"><a href="${escapeHtml(l.url)}" style="display:inline-block;background:#5c1010;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:10px">Reset ${hasMany ? `${escapeHtml(l.label)} ` : ""}password</a></p>`
    )
    .join("");

  const html = `<!doctype html><html><body style="margin:0;background:#f6f1f1;padding:24px 12px">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#1f2937">
  <div style="background:#5c1010;color:#ffffff;padding:18px 24px;font-size:20px;font-weight:bold">RentaFlow</div>
  <div style="padding:24px">
    <p style="margin:0 0 12px">Hi ${escapeHtml(name)},</p>
    <p style="margin:0 0 4px">We received a request to reset your RentaFlow password.</p>
    ${hasMany ? '<p style="margin:8px 0 0;color:#4b5563">Your email is linked to more than one account. Use the button for the account you want to reset.</p>' : ""}
    ${buttons}
    <p style="margin:0;color:#6b7280;font-size:13px">This link expires in ${RESET_MINUTES} minutes and can be used once. If you didn't ask for this, you can ignore this email. Your password won't change.</p>
    <p style="margin:16px 0 0;color:#6b7280;font-size:12px">If the button doesn't work, copy this link into your browser:<br>${links.map((l) => `<span style="word-break:break-all">${escapeHtml(l.url)}</span>`).join("<br>")}</p>
  </div>
</div></body></html>`;

  return { text, html };
}

async function forgotPassword(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }
    // Same reply in every case below, so this endpoint can't be used to find
    // out which emails have accounts.
    const reply = () => res.json({ success: true, data: { message: GENERIC_MESSAGE } });

    if (!isEmailConfigured()) {
      console.error(`[forgot-password] Reset email NOT sent: missing ${missingEmailSettings().join(", ")} in the server environment.`);
      return reply();
    }

    const email = String(req.body.email).trim().toLowerCase();
    const accounts = await findAccounts(email);
    if (!accounts.length) return reply();

    try {
      // Housekeeping: rows older than a day are no use to anyone.
      await prisma.passwordResetToken.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });
      const since = new Date(Date.now() - 60 * 60 * 1000);
      const recent = await prisma.passwordResetToken.count({ where: { email, createdAt: { gte: since } } });
      if (recent >= MAX_EMAILS_PER_HOUR * accounts.length) {
        console.warn("[forgot-password] Hourly email limit reached for one address; no email sent.");
        return reply();
      }

      const expiresAt = new Date(Date.now() + RESET_MINUTES * 60 * 1000);
      const links = [];
      for (const { role, account } of accounts) {
        const token = crypto.randomBytes(32).toString("hex");
        // Older links for this account are marked used (not deleted) so they
        // stop working but still count towards the hourly limit above.
        await prisma.$transaction([
          prisma.passwordResetToken.updateMany({ where: { role, accountId: account.id, usedAt: null }, data: { usedAt: new Date() } }),
          prisma.passwordResetToken.create({ data: { role, accountId: account.id, email, tokenHash: hashToken(token), expiresAt } }),
        ]);
        links.push({ label: MODELS[role].label, url: `${frontendUrl()}/reset-password?token=${token}` });
      }

      const { text, html } = resetEmail(accounts[0].account.name || "there", links);
      await sendEmail({ to: accounts[0].account.email, toName: accounts[0].account.name, subject: "Reset your RentaFlow password", text, html });
    } catch (err) {
      if (isMissingTable(err)) {
        console.error("[forgot-password] The password_reset_tokens table is missing. Run prisma/migrations/20261229000000_password_reset_tokens/migration.sql on the database.");
      } else {
        console.error("[forgot-password] Could not send the reset email:", err.message);
      }
    }
    return reply();
  } catch (err) {
    next(err);
  }
}

async function resetPassword(req, res, next) {
  const invalid = () =>
    res.status(400).json({ success: false, error: "This reset link is invalid or has expired. Request a new one." });
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    const { token, password } = req.body;
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return invalid();
    const tokenHash = hashToken(token);
    const now = new Date();

    const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!row || row.usedAt || row.expiresAt <= now || !MODELS[row.role]) return invalid();

    const model = MODELS[row.role].model();
    const account = await model.findUnique({ where: { id: row.accountId } });
    if (!account?.passwordHash) return invalid();

    // Claim the link first (atomic), so two clicks can't both use it.
    const claimed = await prisma.passwordResetToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return invalid();

    const passwordHash = await bcrypt.hash(password, 10);
    // Same as "log out of all devices": login tokens issued before this
    // moment are refused (cut-off on a whole second, as in logout-all).
    const cutoff = new Date(Math.floor(Date.now() / 1000) * 1000);
    await model.update({ where: { id: account.id }, data: { passwordHash, sessionsValidAfter: cutoff } });
    forgetSessionCutoff(row.role, account.id);
    // No other link for this account stays usable.
    await prisma.passwordResetToken.updateMany({ where: { role: row.role, accountId: account.id, usedAt: null }, data: { usedAt: now } });

    res.json({ success: true, data: { message: "Password updated. You can now log in.", role: row.role } });
  } catch (err) {
    if (isMissingTable(err)) {
      console.error("[reset-password] The password_reset_tokens table is missing. Run the password_reset_tokens migration SQL.");
      return invalid();
    }
    next(err);
  }
}

module.exports = { forgotPassword, resetPassword };
