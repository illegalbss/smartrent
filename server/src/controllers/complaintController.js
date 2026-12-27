const { validationResult } = require("express-validator");
const prisma = require("../config/prisma");

// Tenant submits a complaint/message to their landlord.
async function createComplaint(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    const tenant = await prisma.tenant.findUnique({ where: { id: req.auth.id } });
    const complaint = await prisma.complaint.create({
      data: {
        landlordId: tenant.landlordId,
        tenantId: tenant.id,
        message: req.body.message,
      },
    });
    res.status(201).json({ success: true, data: complaint });
  } catch (err) {
    next(err);
  }
}

// Tenant reports a payment they made directly (transfer, cash, POS) by
// filling in a form. It arrives in the landlord's Messages as a "Payment
// report" so they can check it and record the payment.
const PAY_METHODS = ["Bank transfer", "Cash", "POS", "Mobile money", "Other"];
async function createPaymentReport(req, res, next) {
  try {
    const b = req.body || {};
    const amount = Number(String(b.amount || "").replace(/[,\s₦]/g, ""));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
      return res.status(400).json({ success: false, error: "Enter the amount you paid." });
    }
    const paidOn = new Date(b.paidOn);
    if (Number.isNaN(paidOn.getTime()) || paidOn.getTime() > Date.now() + 864e5 || paidOn.getTime() < Date.now() - 2 * 366 * 864e5) {
      return res.status(400).json({ success: false, error: "Enter the date you paid." });
    }
    if (!PAY_METHODS.includes(b.method)) return res.status(400).json({ success: false, error: "Choose how you paid." });
    const senderName = String(b.senderName || "").trim().slice(0, 100);
    if (b.method === "Bank transfer" && senderName.length < 2) {
      return res.status(400).json({ success: false, error: "Enter the name on the account you sent the money from." });
    }
    const reference = String(b.reference || "").trim().slice(0, 100);
    const note = String(b.note || "").trim().slice(0, 500);

    const tenant = await prisma.tenant.findUnique({ where: { id: req.auth.id }, select: { id: true, landlordId: true } });
    const naira = `₦${amount.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
    const dateText = paidOn.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
    const message = [
      "PAYMENT REPORT — please check and record it",
      `Amount: ${naira}`,
      `Date paid: ${dateText}`,
      `How: ${b.method}`,
      senderName ? `Sender name: ${senderName}` : null,
      reference ? `Reference: ${reference}` : null,
      note ? `Note: ${note}` : null,
    ]
      .filter(Boolean)
      .join("\n");
    const complaint = await prisma.complaint.create({
      data: { landlordId: tenant.landlordId, tenantId: tenant.id, message, category: "Payment report", priority: "HIGH" },
    });
    res.status(201).json({ success: true, data: complaint });
  } catch (err) {
    next(err);
  }
}

// Tenant views their own complaint thread.
async function listOwnComplaints(req, res, next) {
  try {
    const complaints = await prisma.complaint.findMany({
      where: { tenantId: req.auth.id },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: complaints });
  } catch (err) {
    next(err);
  }
}

// Landlord/Secretary inbox of all complaints across their tenants — optionally
// narrowed to one tenant (used by the tenant profile's Complaints tab).
async function listComplaintsForStaff(req, res, next) {
  try {
    const status = req.query.status;
    const tenantId = req.query.tenantId;
    const complaints = await prisma.complaint.findMany({
      where: {
        landlordId: req.landlordId,
        ...(status && { status }),
        ...(tenantId && { tenantId }),
      },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            phone: true,
            room: { select: { roomNumber: true, unitType: true, property: { select: { name: true } } } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: complaints });
  } catch (err) {
    next(err);
  }
}

// Staff logs a complaint on a tenant's behalf (e.g. reported by phone).
async function createComplaintForTenant(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    const tenant = await prisma.tenant.findFirst({
      where: { id: req.params.tenantId, landlordId: req.landlordId },
    });
    if (!tenant) return res.status(404).json({ success: false, error: "Tenant not found." });

    const { message, priority, category } = req.body;
    const complaint = await prisma.complaint.create({
      data: {
        landlordId: req.landlordId,
        tenantId: tenant.id,
        message,
        priority: priority || "MEDIUM",
        category: category || null,
      },
    });
    res.status(201).json({ success: true, data: complaint });
  } catch (err) {
    next(err);
  }
}

// Staff sets priority/category/assignment — independent of resolving the complaint.
async function updateComplaintTriage(req, res, next) {
  try {
    const complaint = await prisma.complaint.findFirst({
      where: { id: req.params.complaintId, landlordId: req.landlordId },
    });
    if (!complaint) return res.status(404).json({ success: false, error: "Complaint not found." });

    const { priority, category, assignedToId, assignedToRole, assignedToName } = req.body;
    const updated = await prisma.complaint.update({
      where: { id: complaint.id },
      data: {
        ...(priority !== undefined && { priority }),
        ...(category !== undefined && { category: category || null }),
        ...(assignedToId !== undefined && {
          assignedToId: assignedToId || null,
          assignedToRole: assignedToId ? assignedToRole : null,
          assignedToName: assignedToId ? assignedToName : null,
        }),
      },
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

async function respondToComplaint(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    const complaint = await prisma.complaint.findFirst({
      where: { id: req.params.complaintId, landlordId: req.landlordId },
    });
    if (!complaint) return res.status(404).json({ success: false, error: "Complaint not found." });

    const updated = await prisma.complaint.update({
      where: { id: complaint.id },
      data: {
        response: req.body.response,
        status: "RESOLVED",
        respondedAt: new Date(),
      },
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

// Staff: permanently remove a complaint (and any reply) — only this
// landlord's own. Nothing else (payments, tenant) is touched.
async function deleteComplaint(req, res, next) {
  try {
    const complaint = await prisma.complaint.findFirst({
      where: { id: req.params.complaintId, landlordId: req.landlordId },
      select: { id: true },
    });
    if (!complaint) return res.status(404).json({ success: false, error: "Complaint not found." });

    await prisma.complaint.delete({ where: { id: complaint.id } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createPaymentReport,
  deleteComplaint,
  createComplaint,
  listOwnComplaints,
  listComplaintsForStaff,
  createComplaintForTenant,
  updateComplaintTriage,
  respondToComplaint,
};
