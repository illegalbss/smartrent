const prisma = require("../config/prisma");
const { buildAccountsReport, parsePeriod } = require("../services/accountsReport");
const { renderAccountsReport, ACCOUNT_DOCS, fileSafe } = require("../services/documents");

const UNIT_TYPES = ["RESIDENTIAL", "COMMERCIAL"];

// Shared query handling: period (from/to), optional property and unit type.
async function readScope(req, res) {
  const period = parsePeriod(req.query);
  if (!period) {
    res.status(400).json({ success: false, error: "Choose a valid date range." });
    return null;
  }
  const scope = {};
  if (req.query.unitType && UNIT_TYPES.includes(req.query.unitType)) scope.unitType = req.query.unitType;
  if (req.query.propertyId) {
    // Only the landlord's own properties.
    const property = await prisma.property.findFirst({ where: { id: String(req.query.propertyId), landlordId: req.landlordId }, select: { id: true, name: true } });
    if (!property) {
      res.status(404).json({ success: false, error: "Property not found." });
      return null;
    }
    scope.propertyId = property.id;
    scope.propertyName = property.name;
  }
  return { period, scope };
}

// GET /accounts — general account, or ?propertyId= / ?unitType=COMMERCIAL
async function getAccounts(req, res, next) {
  try {
    const q = await readScope(req, res);
    if (!q) return;
    const report = await buildAccountsReport(req.landlordId, q.period, q.scope);
    res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
}

// GET /accounts/report?type=general|property|stores|owing|paid|partial
async function downloadAccountsReport(req, res, next) {
  try {
    const type = String(req.query.type || "general");
    if (!ACCOUNT_DOCS[type]) return res.status(400).json({ success: false, error: "Unknown report." });
    const q = await readScope(req, res);
    if (!q) return;
    if (type === "property" && !q.scope.propertyId) return res.status(400).json({ success: false, error: "Choose a property." });
    if (type === "stores") q.scope.unitType = "COMMERCIAL";

    const report = await buildAccountsReport(req.landlordId, q.period, q.scope);
    const l = await prisma.landlord.findUnique({ where: { id: req.landlordId }, select: { name: true, phone: true, email: true } });
    const landlord = { name: l?.name || "Landlord", phone: l?.phone || "", email: l?.email || "" };
    const buffer = await renderAccountsReport({ report, landlord, type, propertyName: q.scope.propertyName });

    const range = `${q.period.from.toISOString().slice(0, 10)}_to_${q.period.to.toISOString().slice(0, 10)}`;
    const base =
      type === "property"
        ? `${fileSafe(q.scope.propertyName)}_Account`
        : { general: "General_Account", stores: "Stores_Account", owing: "Owing_Register", paid: "Fully_Paid_Register", partial: "Part_Payment_Register" }[type];
    const scopePart = type !== "property" && q.scope.propertyName ? `_${fileSafe(q.scope.propertyName)}` : "";
    res.set("Content-Type", "application/pdf");
    res.set("Content-Disposition", `attachment; filename="${base}${scopePart}_${range}.pdf"`);
    res.set("Cache-Control", "private, no-store");
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

module.exports = { getAccounts, downloadAccountsReport };
