const prisma = require("../config/prisma");
const storage = require("../services/storage");
const { tenantAccountStatus } = require("../services/accounts");
const { renderReceipt, renderInvoice, renderStatement, renderTenantFile, renderFinancialReport, fileSafe, MONTH_NAMES } = require("../services/documents");

// Everything the documents need, from the database.
const TENANT_INCLUDE = {
  room: { include: { property: { select: { name: true, address: true } } } },
  payments: { orderBy: { datePaid: "asc" } },
};

async function landlordInfo(landlordId) {
  const l = await prisma.landlord.findUnique({ where: { id: landlordId }, select: { name: true, phone: true, email: true } });
  return { name: l?.name || "Landlord", phone: l?.phone || "", email: l?.email || "" };
}

const today = () => new Date().toISOString().slice(0, 10);

function sendPdf(res, buffer, filename) {
  res.set("Content-Type", "application/pdf");
  res.set("Content-Disposition", `attachment; filename="${filename}"`);
  res.set("Cache-Control", "private, no-store");
  res.send(buffer);
}

async function statementFor(tenant, res) {
  const landlord = await landlordInfo(tenant.landlordId);
  const buffer = await renderStatement({ tenant, landlord });
  sendPdf(res, buffer, `${fileSafe(tenant.name)}_Statement_${today()}.pdf`);
}

// Tenant downloads their own statement.
async function downloadOwnStatement(req, res, next) {
  try {
    const tenant = await prisma.tenant.findUnique({ where: { id: req.auth.id }, include: TENANT_INCLUDE });
    if (!tenant) return res.status(404).json({ success: false, error: "Tenant not found." });
    await statementFor(tenant, res);
  } catch (err) {
    next(err);
  }
}

// Staff downloads a statement for any tenant they manage.
async function downloadTenantStatement(req, res, next) {
  try {
    const tenant = await prisma.tenant.findFirst({ where: { id: req.params.tenantId, landlordId: req.landlordId }, include: TENANT_INCLUDE });
    if (!tenant) return res.status(404).json({ success: false, error: "Tenant not found." });
    await statementFor(tenant, res);
  } catch (err) {
    next(err);
  }
}

async function receiptFor(tenant, paymentId, res) {
  const index = tenant.payments.findIndex((p) => p.id === paymentId);
  if (index === -1) return res.status(404).json({ success: false, error: "Payment not found." });
  const payment = tenant.payments[index];
  const landlord = await landlordInfo(tenant.landlordId);
  const buffer = await renderReceipt({ tenant, payment, landlord, receiptIndex: index + 1 });
  sendPdf(res, buffer, `${fileSafe(tenant.name)}_Receipt_${String(index + 1).padStart(3, "0")}.pdf`);
}

// Staff downloads a receipt for one specific payment.
async function downloadReceipt(req, res, next) {
  try {
    const tenant = await prisma.tenant.findFirst({ where: { id: req.params.tenantId, landlordId: req.landlordId }, include: TENANT_INCLUDE });
    if (!tenant) return res.status(404).json({ success: false, error: "Tenant not found." });
    await receiptFor(tenant, req.params.paymentId, res);
  } catch (err) {
    next(err);
  }
}

// Tenant downloads a receipt for one of their own payments.
async function downloadOwnReceipt(req, res, next) {
  try {
    const tenant = await prisma.tenant.findUnique({ where: { id: req.auth.id }, include: TENANT_INCLUDE });
    if (!tenant) return res.status(404).json({ success: false, error: "Tenant not found." });
    await receiptFor(tenant, req.params.paymentId, res);
  } catch (err) {
    next(err);
  }
}

// Staff downloads an invoice for what the tenant owes (or the next period).
async function downloadInvoice(req, res, next) {
  try {
    const tenant = await prisma.tenant.findFirst({ where: { id: req.params.tenantId, landlordId: req.landlordId }, include: TENANT_INCLUDE });
    if (!tenant) return res.status(404).json({ success: false, error: "Tenant not found." });
    if (!tenant.room) return res.status(409).json({ success: false, error: "Tenant is not assigned to a room." });

    const status = tenantAccountStatus(tenant);
    const landlord = await landlordInfo(req.landlordId);
    const stamp = today().replace(/-/g, "");
    const invoiceNo = `INV-${tenant.id.slice(-6).toUpperCase()}-${stamp}`;
    const buffer = await renderInvoice({ tenant, landlord, status, invoiceNo });
    sendPdf(res, buffer, `${fileSafe(tenant.name)}_Invoice_${today()}.pdf`);
  } catch (err) {
    next(err);
  }
}

// Staff: a tenant's financial report for a year (?year=2026) or one month (&month=0-11).
async function downloadFinancialReport(req, res, next) {
  try {
    const thisYear = new Date().getFullYear();
    const year = Number.parseInt(req.query.year, 10);
    if (!Number.isInteger(year) || year < 2000 || year > thisYear + 1) {
      return res.status(400).json({ success: false, error: "Choose a valid year." });
    }
    const rawMonth = req.query.month;
    const month = rawMonth === undefined || rawMonth === "ALL" ? "ALL" : Number.parseInt(rawMonth, 10);
    if (month !== "ALL" && !(month >= 0 && month <= 11)) {
      return res.status(400).json({ success: false, error: "Choose a valid month." });
    }
    const tenant = await prisma.tenant.findFirst({ where: { id: req.params.tenantId, landlordId: req.landlordId }, include: TENANT_INCLUDE });
    if (!tenant) return res.status(404).json({ success: false, error: "Tenant not found." });

    const landlord = await landlordInfo(req.landlordId);
    const buffer = await renderFinancialReport({ tenant, landlord, year, month });
    const period = month === "ALL" ? String(year) : `${MONTH_NAMES[month]}_${year}`;
    sendPdf(res, buffer, `${fileSafe(tenant.name)}_Financial_Report_${period}.pdf`);
  } catch (err) {
    next(err);
  }
}

// Staff: the printable Tenant File — profile, identity, tenancy, full account
// history and documents on file. The photo is optional: if it can't be read
// the file still prints, with the tenant's initials instead.
async function downloadTenantFile(req, res, next) {
  try {
    const tenant = await prisma.tenant.findFirst({
      where: { id: req.params.tenantId, landlordId: req.landlordId },
      include: { ...TENANT_INCLUDE, documents: { orderBy: { createdAt: "asc" }, select: { type: true, fileName: true, createdAt: true } } },
    });
    if (!tenant) return res.status(404).json({ success: false, error: "Tenant not found." });

    let photo = null;
    if (tenant.photoUrl) {
      try {
        photo = (await storage.getFile(tenant.photoUrl)).buffer;
      } catch (err) {
        console.warn("Tenant file: photo unavailable:", err.message);
      }
    }
    const landlord = await landlordInfo(req.landlordId);
    const buffer = await renderTenantFile({ tenant, landlord, photo });
    sendPdf(res, buffer, `${fileSafe(tenant.name)}_Tenant_File_${today()}.pdf`);
  } catch (err) {
    next(err);
  }
}

module.exports = { downloadOwnStatement, downloadOwnReceipt, downloadTenantStatement, downloadReceipt, downloadInvoice, downloadFinancialReport, downloadTenantFile };
