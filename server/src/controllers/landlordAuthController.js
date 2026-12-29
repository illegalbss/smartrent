const bcrypt = require("bcryptjs");
const { validationResult } = require("express-validator");
const prisma = require("../config/prisma");
const { signToken } = require("../utils/jwt");
const { isSubscriptionBlocked, subscriptionBlockedMessage } = require("../services/subscriptionGuard");
const { logLoginAttempt } = require("../services/activityLog");
const { newLandlordBilling } = require("../services/billing");
const { sendLandlordWelcome } = require("../services/notifyEmail");

function sanitize(landlord) {
  // Never send password hashes or payment keys to a browser.
  const { passwordHash, paystackSecretKeyEnc, ...rest } = landlord;
  return rest;
}

async function signup(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    const { name, email, password, phone, accountType } = req.body;
    const existing = await prisma.landlord.findUnique({ where: { email: email.toLowerCase() } });
    if (existing) {
      return res.status(409).json({ success: false, error: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const landlord = await prisma.landlord.create({
      data: {
        name,
        email: email.toLowerCase(),
        passwordHash,
        phone,
        // Individual vs. Organization — carried into Payout Setup later so the
        // landlord doesn't have to answer the same question twice; they can
        // still change it there before actually creating the Paystack subaccount.
        ...(accountType && ["INDIVIDUAL", "ORGANIZATION"].includes(accountType) && { accountType }),
        // Free trial, once RentaFlow billing has started.
        ...(await newLandlordBilling()),
      },
    });

    sendLandlordWelcome({ landlord }); // in the background; never holds up sign-up
    const token = signToken({ id: landlord.id, role: "landlord" });
    res.status(201).json({ success: true, data: { token, landlord: sanitize(landlord) } });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    const { email, password } = req.body;
    const landlord = await prisma.landlord.findUnique({ where: { email: email.toLowerCase() } });
    if (!landlord) {
      await logLoginAttempt({ req, userRole: "LANDLORD", action: "LOGIN_FAILED", attemptedEmail: email });
      return res.status(401).json({ success: false, error: "Invalid email or password." });
    }

    const valid = await bcrypt.compare(password, landlord.passwordHash);
    if (!valid) {
      await logLoginAttempt({
        req,
        userId: landlord.id,
        userName: landlord.name,
        userRole: "LANDLORD",
        landlordId: landlord.id,
        action: "LOGIN_FAILED",
      });
      return res.status(401).json({ success: false, error: "Invalid email or password." });
    }

    if (isSubscriptionBlocked(landlord.subscriptionStatus)) {
      await logLoginAttempt({
        req,
        userId: landlord.id,
        userName: landlord.name,
        userRole: "LANDLORD",
        landlordId: landlord.id,
        action: "LOGIN_FAILED",
      });
      return res.status(402).json({
        success: false,
        error: subscriptionBlockedMessage(landlord.subscriptionStatus),
        code: "SUBSCRIPTION_BLOCKED",
      });
    }

    await logLoginAttempt({
      req,
      userId: landlord.id,
      userName: landlord.name,
      userRole: "LANDLORD",
      landlordId: landlord.id,
      action: "LOGIN_SUCCESS",
    });

    const token = signToken({ id: landlord.id, role: "landlord" });
    res.json({ success: true, data: { token, landlord: sanitize(landlord) } });
  } catch (err) {
    next(err);
  }
}

async function getProfile(req, res, next) {
  try {
    const landlord = await prisma.landlord.findUnique({ where: { id: req.auth.id } });
    if (!landlord) return res.status(404).json({ success: false, error: "Landlord not found." });
    res.json({ success: true, data: sanitize(landlord) });
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { name, phone } = req.body;
    const landlord = await prisma.landlord.update({
      where: { id: req.auth.id },
      data: { name, phone },
    });
    res.json({ success: true, data: sanitize(landlord) });
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }
    const { currentPassword, newPassword } = req.body;
    const landlord = await prisma.landlord.findUnique({ where: { id: req.auth.id } });

    const valid = await bcrypt.compare(currentPassword, landlord.passwordHash);
    if (!valid) return res.status(401).json({ success: false, error: "Current password is incorrect." });

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.landlord.update({ where: { id: landlord.id }, data: { passwordHash } });
    res.json({ success: true, data: { message: "Password updated successfully." } });
  } catch (err) {
    next(err);
  }
}

// Landlord-only: login attempts (successful and failed) on this landlord's
// account and their secretaries' accounts — the same records the Super
// Admin sees, scoped to this landlord. Read-only; nothing can delete them.
async function listLoginActivity(req, res, next) {
  try {
    const logs = await prisma.activityLog.findMany({
      where: { landlordId: req.auth.id },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, userName: true, userRole: true, action: true, attemptedEmail: true, ipAddress: true, createdAt: true },
    });
    res.json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
}

// Everything the landlord and their secretaries did (see middleware/staffActivity).
// Append-only: there is no route to edit or delete these rows.
async function listStaffActivity(req, res, next) {
  try {
    const take = Math.min(Math.max(parseInt(req.query.limit, 10) || 500, 1), 2000);
    const rows = await prisma.staffActivity.findMany({
      where: { landlordId: req.auth.id },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true, actorId: true, actorRole: true, actorName: true, action: true, category: true,
        summary: true, entityId: true, details: true, ipAddress: true, createdAt: true,
      },
    });
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

module.exports = { signup, login, getProfile, updateProfile, changePassword, listLoginActivity, listStaffActivity };
