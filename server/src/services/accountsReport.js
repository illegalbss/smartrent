// Account reports for the General Account, a Property Account and the
// Stores account. All three are views of the same rows, built from the
// shared per-tenant ledgers (services/accounts.js), so a property's figures
// always add up into the general account.
//
// A "row" is one tenant's account on one property (a tenant who moved can
// have a row on each). For the reporting period it shows:
//   previous outstanding (brought forward) + rent charged = total due
//   − amount paid in the period = current balance
// Old debt is never counted as new rent, and money received is kept apart
// from rent charged.
const prisma = require("../config/prisma");
const { loadPortfolio } = require("./portfolio");
const { periodSummary, methodOf, receiptNo } = require("./accounts");
const { annualizedRent } = require("./rentFrequency");

const round2 = (n) => Math.round(n * 100) / 100;
const DAY = 86400000;

function parsePeriod(query) {
  const now = new Date();
  const from = query.from ? new Date(`${String(query.from).slice(0, 10)}T00:00:00Z`) : new Date(Date.UTC(now.getFullYear(), 0, 1));
  const to = query.to ? new Date(`${String(query.to).slice(0, 10)}T23:59:59.999Z`) : now;
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return null;
  return { from, to };
}

function rowStatus(s) {
  if (s.closing <= 0.005) return "PAID";
  if (s.received > 0.005) return "PARTIAL";
  return "OWING";
}

async function staffNames(landlordId) {
  const [landlord, secretaries] = await Promise.all([
    prisma.landlord.findUnique({ where: { id: landlordId }, select: { id: true, name: true } }),
    prisma.secretary.findMany({ where: { landlordId }, select: { id: true, name: true } }),
  ]);
  const map = new Map(secretaries.map((s) => [s.id, `${s.name} (secretary)`]));
  if (landlord) map.set(landlord.id, `${landlord.name} (landlord)`);
  return map;
}

// scope: { propertyId?, unitType? ("RESIDENTIAL" | "COMMERCIAL") }
async function buildAccountsReport(landlordId, { from, to }, scope = {}) {
  const portfolio = await loadPortfolio(landlordId, to < new Date() ? new Date() : to);
  const names = await staffNames(landlordId);

  const properties = scope.propertyId ? portfolio.properties.filter((p) => p.id === scope.propertyId) : portfolio.properties;
  const unitOk = (room) => !scope.unitType || room.unitType === scope.unitType;
  const scopeRooms = new Map();
  for (const p of properties) for (const r of p.rooms) if (unitOk(r)) scopeRooms.set(r.id, { room: r, property: p });

  // Rows: one per tenant per property in scope.
  const rows = [];
  for (const a of portfolio.accounts) {
    const t = a.tenant;
    const byPropertyRooms = new Map();
    for (const e of a.ledger.entries) {
      if (!e.roomId || !scopeRooms.has(e.roomId)) continue;
      const pid = scopeRooms.get(e.roomId).property.id;
      if (!byPropertyRooms.has(pid)) byPropertyRooms.set(pid, new Set());
      byPropertyRooms.get(pid).add(e.roomId);
    }
    const currentInScope = t.roomId && scopeRooms.has(t.roomId);
    if (currentInScope) {
      const pid = scopeRooms.get(t.roomId).property.id;
      if (!byPropertyRooms.has(pid)) byPropertyRooms.set(pid, new Set());
      byPropertyRooms.get(pid).add(t.roomId);
    }
    for (const [pid, roomIds] of byPropertyRooms) {
      const s = periodSummary(a.ledger.entries, { from, to, roomIds });
      const isCurrent = currentInScope && scopeRooms.get(t.roomId).property.id === pid;
      // Former tenants only appear when something happened in the period or they still owe.
      if (!isCurrent && Math.abs(s.closing) < 0.005 && s.charged < 0.005 && s.received < 0.005) continue;
      const roomEntry = isCurrent ? scopeRooms.get(t.roomId) : scopeRooms.get([...roomIds][0]);
      const room = roomEntry.room;
      rows.push({
        tenantId: t.id,
        tenantName: t.name,
        businessName: t.businessName || null,
        phone: t.phone || null,
        propertyId: pid,
        propertyName: roomEntry.property.name,
        roomId: room.id,
        roomNumber: room.roomNumber,
        unitType: room.unitType,
        rent: Number(room.rentAmount),
        rentFrequency: room.rentFrequency,
        previousOutstanding: s.broughtForward,
        charged: s.charged,
        totalDue: round2(s.broughtForward + s.charged),
        paid: s.received,
        balance: s.closing,
        status: rowStatus(s),
        nextDueDate: isCurrent ? a.nextDueDate : null,
        isOverdue: isCurrent ? a.isOverdue : s.closing > 0.005,
        former: !isCurrent,
        leaseEnds: isCurrent ? t.dateExpiration : null,
      });
    }
  }
  rows.sort((x, y) => x.propertyName.localeCompare(y.propertyName) || x.roomNumber.localeCompare(y.roomNumber, undefined, { numeric: true }) || x.tenantName.localeCompare(y.tenantName));

  // Vacant units in scope.
  const occupiedRoomIds = new Set(portfolio.accounts.filter((a) => a.tenant.roomId).map((a) => a.tenant.roomId));
  const vacant = [...scopeRooms.values()]
    .filter(({ room }) => !occupiedRoomIds.has(room.id))
    .map(({ room, property }) => ({
      propertyId: property.id,
      propertyName: property.name,
      roomId: room.id,
      roomNumber: room.roomNumber,
      unitType: room.unitType,
      rent: Number(room.rentAmount),
      rentFrequency: room.rentFrequency,
    }))
    .sort((x, y) => x.propertyName.localeCompare(y.propertyName) || x.roomNumber.localeCompare(y.roomNumber, undefined, { numeric: true }));

  // Payments received in the period, in scope.
  const payments = [];
  for (const a of portfolio.accounts) {
    for (const p of a.tenant.payments) {
      const d = new Date(p.datePaid);
      if (d < from || d > to || !p.roomId || !scopeRooms.has(p.roomId)) continue;
      const { room, property } = scopeRooms.get(p.roomId);
      payments.push({
        id: p.id,
        date: p.datePaid,
        tenantId: a.tenant.id,
        tenantName: a.tenant.name,
        propertyId: property.id,
        propertyName: property.name,
        roomNumber: room.roomNumber,
        unitType: room.unitType,
        reference: receiptNo(p),
        amount: Number(p.amount),
        status: p.status,
        method: methodOf(p),
        recordedBy: p.source === "PAYSTACK" ? "Tenant (online)" : names.get(p.createdById) || (p.createdByRole === "SECRETARY" ? "Secretary" : "Landlord"),
        counted: p.status !== "OWING",
      });
    }
  }
  payments.sort((x, y) => new Date(y.date) - new Date(x.date));

  // Per-property breakdown (sum of its rows, so it reconciles).
  const perProperty = properties
    .map((p) => {
      const units = p.rooms.filter(unitOk);
      if (scope.unitType && !units.length) return null;
      const pr = rows.filter((r) => r.propertyId === p.id);
      const occupied = units.filter((r) => occupiedRoomIds.has(r.id)).length;
      const sum = (k) => round2(pr.reduce((s, r) => s + r[k], 0));
      return {
        id: p.id,
        name: p.name,
        address: p.address,
        propertyType: p.propertyType,
        residentialUnits: units.filter((r) => r.unitType === "RESIDENTIAL").length,
        stores: units.filter((r) => r.unitType === "COMMERCIAL").length,
        totalUnits: units.length,
        occupied,
        vacant: units.length - occupied,
        occupancyRate: units.length ? Math.round((occupied / units.length) * 1000) / 10 : 0,
        expectedAnnual: round2(units.filter((r) => occupiedRoomIds.has(r.id)).reduce((s, r) => s + annualizedRent(r.rentAmount, r.rentFrequency), 0)),
        previousOutstanding: sum("previousOutstanding"),
        charged: sum("charged"),
        totalDue: sum("totalDue"),
        received: sum("paid"),
        outstanding: round2(pr.reduce((s, r) => s + Math.max(r.balance, 0), 0)),
        credit: round2(pr.reduce((s, r) => s + Math.max(-r.balance, 0), 0)),
      };
    })
    .filter(Boolean);

  const sumP = (k) => round2(perProperty.reduce((s, p) => s + p[k], 0));
  const current = rows.filter((r) => !r.former);
  const in60 = new Date(Date.now() + 60 * DAY);
  const totals = {
    properties: perProperty.length,
    residentialUnits: sumP("residentialUnits"),
    stores: sumP("stores"),
    totalUnits: sumP("totalUnits"),
    occupied: sumP("occupied"),
    vacant: sumP("vacant"),
    occupancyRate: sumP("totalUnits") ? Math.round((sumP("occupied") / sumP("totalUnits")) * 1000) / 10 : 0,
    expectedAnnual: sumP("expectedAnnual"),
    previousOutstanding: sumP("previousOutstanding"),
    charged: sumP("charged"),
    totalDue: sumP("totalDue"),
    received: sumP("received"),
    outstanding: sumP("outstanding"),
    credit: sumP("credit"),
    collectionRate: sumP("totalDue") > 0 ? Math.round((sumP("received") / sumP("totalDue")) * 1000) / 10 : 0,
    tenants: current.length,
    fullyPaid: current.filter((r) => r.status === "PAID").length,
    partial: current.filter((r) => r.status === "PARTIAL").length,
    owing: current.filter((r) => r.status === "OWING").length,
    formerOwing: rows.filter((r) => r.former && r.balance > 0.005).length,
    leasesExpiringSoon: current.filter((r) => r.leaseEnds && new Date(r.leaseEnds) <= in60 && new Date(r.leaseEnds) >= new Date(Date.now() - DAY)).length,
    paymentsCount: payments.filter((p) => p.counted).length,
  };

  return {
    period: { from, to },
    scope: { propertyId: scope.propertyId || null, unitType: scope.unitType || null },
    totals,
    properties: perProperty,
    rows,
    vacant,
    payments,
    leasesExpiring: current
      .filter((r) => r.leaseEnds && new Date(r.leaseEnds) <= in60 && new Date(r.leaseEnds) >= new Date(Date.now() - DAY))
      .map((r) => ({ tenantId: r.tenantId, tenantName: r.tenantName, propertyName: r.propertyName, roomNumber: r.roomNumber, leaseEnds: r.leaseEnds })),
  };
}

module.exports = { buildAccountsReport, parsePeriod };
