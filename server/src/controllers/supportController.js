// Help & Support chat between a landlord's side (landlord or secretary) and
// RentaFlow (the super admin). Every new staff message emails the admin and
// shows as unread on the super admin page; every admin reply emails the person
// who opened the conversation and shows as unread on their side.
const prisma = require("../config/prisma");
const { sendMail, isMailerConfigured } = require("../services/mailer");
const { getSettings } = require("../services/billing");

const TOPICS = ["Using RentaFlow", "Payments & receiving rent", "Set up a payment provider for me", "My subscription", "Something isn't working", "Other"];
const MAX_BODY = 2000;
const DAILY_LIMIT = 30; // messages per landlord account per day, to stop floods

const webUrl = () => (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/+$/, "");

async function tryMail(message) {
  if (!message.to || !isMailerConfigured()) return;
  try {
    await Promise.race([sendMail(message), new Promise((_, reject) => setTimeout(() => reject(new Error("mail timeout")), 8000))]);
  } catch (err) {
    console.error("Support email failed:", err.message);
  }
}

async function adminEmails() {
  const settings = await getSettings();
  if (settings.notifyEmail) return settings.notifyEmail;
  const admins = await prisma.superAdmin.findMany({ select: { email: true } });
  return admins.map((a) => a.email).join(", ");
}

// Works for landlords and secretaries, even when the account is view-only.
async function staffContext(req) {
  const role = req.auth.role;
  if (role === "landlord") {
    const l = await prisma.landlord.findUnique({ where: { id: req.auth.id }, select: { id: true, name: true, email: true } });
    return l && { landlordId: l.id, landlordName: l.name, userId: l.id, role: "LANDLORD", name: l.name, email: l.email };
  }
  if (role === "secretary") {
    const s = await prisma.secretary.findUnique({ where: { id: req.auth.id }, select: { id: true, name: true, email: true, landlord: { select: { id: true, name: true } } } });
    return s && { landlordId: s.landlord.id, landlordName: s.landlord.name, userId: s.id, role: "SECRETARY", name: s.name, email: s.email };
  }
  return null;
}

function cleanBody(v) {
  return String(v || "").trim().slice(0, MAX_BODY);
}

async function overDailyLimit(landlordId) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const count = await prisma.supportMessage.count({ where: { fromAdmin: false, createdAt: { gte: since }, thread: { landlordId } } });
  return count >= DAILY_LIMIT;
}

function alertAdmin({ ctx, thread, body, isNew }) {
  return adminEmails().then((to) =>
    tryMail({
      to,
      subject: `${isNew ? "New support message" : "Reply"} from ${ctx.landlordName}: ${thread.topic}`,
      text: [
        `${ctx.name} (${ctx.role === "LANDLORD" ? "landlord" : `secretary for ${ctx.landlordName}`}) wrote:`,
        "",
        body,
        "",
        `Reply on your super admin page: ${webUrl()}/admin  (Support)`,
      ].join("\n"),
    })
  );
}

// ---------------------------------------------------------------------------
// Landlord / secretary side

function staffGuard(req, res, next) {
  if (req.auth.role !== "landlord" && req.auth.role !== "secretary") {
    return res.status(403).json({ success: false, error: "Insufficient permissions." });
  }
  next();
}

async function listMyThreads(req, res, next) {
  try {
    const ctx = await staffContext(req);
    if (!ctx) return res.status(404).json({ success: false, error: "Account not found." });
    const threads = await prisma.supportThread.findMany({
      where: { landlordId: ctx.landlordId },
      orderBy: { lastMessageAt: "desc" },
      take: 50,
      include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    res.json({
      success: true,
      data: {
        topics: TOPICS,
        unread: threads.filter((t) => t.staffUnread).length,
        threads: threads.map(({ messages, ...t }) => ({ ...t, lastMessage: messages[0]?.body?.slice(0, 140) || "" })),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function createThread(req, res, next) {
  try {
    const ctx = await staffContext(req);
    if (!ctx) return res.status(404).json({ success: false, error: "Account not found." });
    const topic = TOPICS.includes(req.body?.topic) ? req.body.topic : "Other";
    const body = cleanBody(req.body?.message);
    if (body.length < 5) return res.status(400).json({ success: false, error: "Please describe what you need help with." });
    if (await overDailyLimit(ctx.landlordId)) {
      return res.status(429).json({ success: false, error: "You've sent a lot of messages today. Please wait for RentaFlow to reply." });
    }
    const thread = await prisma.supportThread.create({
      data: {
        landlordId: ctx.landlordId,
        openedById: ctx.userId,
        openedByRole: ctx.role,
        openedByName: ctx.name,
        topic,
        messages: { create: { authorName: ctx.name, body } },
      },
    });
    await alertAdmin({ ctx, thread, body, isNew: true });
    res.status(201).json({ success: true, data: thread });
  } catch (err) {
    next(err);
  }
}

async function getMyThread(req, res, next) {
  try {
    const ctx = await staffContext(req);
    if (!ctx) return res.status(404).json({ success: false, error: "Account not found." });
    const thread = await prisma.supportThread.findFirst({
      where: { id: req.params.threadId, landlordId: ctx.landlordId },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!thread) return res.status(404).json({ success: false, error: "Conversation not found." });
    if (thread.staffUnread) await prisma.supportThread.update({ where: { id: thread.id }, data: { staffUnread: false } });
    res.json({ success: true, data: { ...thread, staffUnread: false } });
  } catch (err) {
    next(err);
  }
}

async function replyAsStaff(req, res, next) {
  try {
    const ctx = await staffContext(req);
    if (!ctx) return res.status(404).json({ success: false, error: "Account not found." });
    const thread = await prisma.supportThread.findFirst({ where: { id: req.params.threadId, landlordId: ctx.landlordId } });
    if (!thread) return res.status(404).json({ success: false, error: "Conversation not found." });
    const body = cleanBody(req.body?.message);
    if (!body) return res.status(400).json({ success: false, error: "Type a message." });
    if (await overDailyLimit(ctx.landlordId)) {
      return res.status(429).json({ success: false, error: "You've sent a lot of messages today. Please wait for RentaFlow to reply." });
    }
    const now = new Date();
    const [message] = await prisma.$transaction([
      prisma.supportMessage.create({ data: { threadId: thread.id, authorName: ctx.name, body } }),
      prisma.supportThread.update({ where: { id: thread.id }, data: { status: "OPEN", adminUnread: true, lastMessageAt: now } }),
    ]);
    await alertAdmin({ ctx, thread, body, isNew: false });
    res.status(201).json({ success: true, data: message });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Super admin side

async function adminListThreads(req, res, next) {
  try {
    const where = {};
    if (["OPEN", "ANSWERED", "CLOSED"].includes(req.query.status)) where.status = req.query.status;
    const [threads, unread] = await Promise.all([
      prisma.supportThread.findMany({
        where,
        orderBy: [{ adminUnread: "desc" }, { lastMessageAt: "desc" }],
        take: 200,
        include: { landlord: { select: { name: true, email: true, phone: true } }, messages: { orderBy: { createdAt: "desc" }, take: 1 } },
      }),
      prisma.supportThread.count({ where: { adminUnread: true } }),
    ]);
    res.json({
      success: true,
      data: { unread, threads: threads.map(({ messages, ...t }) => ({ ...t, lastMessage: messages[0]?.body?.slice(0, 160) || "" })) },
    });
  } catch (err) {
    next(err);
  }
}

async function adminUnreadCount(req, res, next) {
  try {
    res.json({ success: true, data: { unread: await prisma.supportThread.count({ where: { adminUnread: true } }) } });
  } catch (err) {
    next(err);
  }
}

async function adminGetThread(req, res, next) {
  try {
    const thread = await prisma.supportThread.findUnique({
      where: { id: req.params.threadId },
      include: { landlord: { select: { name: true, email: true, phone: true } }, messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!thread) return res.status(404).json({ success: false, error: "Conversation not found." });
    if (thread.adminUnread) await prisma.supportThread.update({ where: { id: thread.id }, data: { adminUnread: false } });
    res.json({ success: true, data: { ...thread, adminUnread: false } });
  } catch (err) {
    next(err);
  }
}

async function adminReply(req, res, next) {
  try {
    const thread = await prisma.supportThread.findUnique({ where: { id: req.params.threadId } });
    if (!thread) return res.status(404).json({ success: false, error: "Conversation not found." });
    const body = cleanBody(req.body?.message);
    if (!body) return res.status(400).json({ success: false, error: "Type a reply." });
    const [message] = await prisma.$transaction([
      prisma.supportMessage.create({ data: { threadId: thread.id, fromAdmin: true, authorName: "RentaFlow support", body } }),
      prisma.supportThread.update({ where: { id: thread.id }, data: { status: "ANSWERED", staffUnread: true, adminUnread: false, lastMessageAt: new Date() } }),
    ]);
    // Email whoever opened the conversation (landlord or secretary).
    const opener =
      thread.openedByRole === "SECRETARY"
        ? await prisma.secretary.findUnique({ where: { id: thread.openedById }, select: { email: true, name: true } })
        : await prisma.landlord.findUnique({ where: { id: thread.openedById }, select: { email: true, name: true } });
    await tryMail({
      to: opener?.email,
      subject: `RentaFlow support replied: ${thread.topic}`,
      text: [
        `Hello ${opener?.name || ""},`,
        "",
        "RentaFlow support replied to your message:",
        "",
        body,
        "",
        `See the conversation and reply: ${webUrl()}/dashboard/staff/support`,
      ].join("\n"),
    });
    res.status(201).json({ success: true, data: message });
  } catch (err) {
    next(err);
  }
}

async function adminSetStatus(req, res, next) {
  try {
    const status = req.body?.status === "CLOSED" ? "CLOSED" : "OPEN";
    const updated = await prisma.supportThread.updateMany({ where: { id: req.params.threadId }, data: { status, ...(status === "CLOSED" && { adminUnread: false }) } });
    if (!updated.count) return res.status(404).json({ success: false, error: "Conversation not found." });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  TOPICS,
  staffGuard,
  listMyThreads,
  createThread,
  getMyThread,
  replyAsStaff,
  adminListThreads,
  adminUnreadCount,
  adminGetThread,
  adminReply,
  adminSetStatus,
};
