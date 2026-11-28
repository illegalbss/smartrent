// Loads a landlord's whole portfolio once and builds every tenant's ledger,
// so property accounts, the stores account and the general account all come
// from the same numbers and always add up.
const prisma = require("../config/prisma");
const { tenantAccountStatus } = require("./accounts");

const round2 = (n) => Math.round(n * 100) / 100;

async function loadPortfolio(landlordId, now = new Date()) {
  const [properties, tenants] = await Promise.all([
    prisma.property.findMany({
      where: { landlordId },
      include: { rooms: { orderBy: { roomNumber: "asc" } } },
      orderBy: { createdAt: "asc" },
    }),
    // Every tenant, including former ones (no room): their history still
    // belongs to the units they rented.
    prisma.tenant.findMany({
      where: { landlordId },
      include: {
        room: { include: { property: { select: { id: true, name: true, address: true, propertyType: true } } } },
        payments: { orderBy: { datePaid: "asc" } },
      },
    }),
  ]);

  const roomInfo = new Map();
  for (const p of properties) for (const r of p.rooms) roomInfo.set(r.id, { room: r, property: p });

  const accounts = tenants.map((tenant) => {
    const status = tenantAccountStatus(tenant, now);
    // Balance owed per property (a tenant who moved can owe on two).
    const byProperty = new Map();
    for (const e of status.ledger.entries) {
      const pid = e.roomId ? roomInfo.get(e.roomId)?.property.id ?? null : null;
      byProperty.set(pid, round2((byProperty.get(pid) || 0) + e.debit - e.credit));
    }
    return { tenant, ...status, byProperty };
  });

  return { properties, roomInfo, accounts, now };
}

// What tenants owe on one property (never offset by another tenant's credit).
function propertyOutstanding(portfolio, propertyId) {
  return round2(portfolio.accounts.reduce((s, a) => s + Math.max(a.byProperty.get(propertyId) || 0, 0), 0));
}

module.exports = { loadPortfolio, propertyOutstanding };
