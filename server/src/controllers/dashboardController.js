const prisma = require("../config/prisma");
const { summarizePayments } = require("../services/financeSummary");
const { loadPortfolio } = require("../services/portfolio");

function emptyBucket() {
  return { totalProperties: 0, totalRooms: 0, occupiedRooms: 0, vacantRooms: 0, occupancyRate: 0 };
}

async function buildFinanceSummary(landlordId) {
  const payments = await prisma.payment.findMany({
    where: { landlordId },
    select: { amount: true, status: true, datePaid: true, source: true },
  });

  // Tenants who owe anything, from the shared accounts (every missed period,
  // part payments and balances brought forward all count).
  const portfolio = await loadPortfolio(landlordId);
  const owing = portfolio.accounts.filter((a) => a.tenant.roomId && a.outstanding > 0.005);
  const inArrears = owing.map((a) => {
    const last = a.tenant.payments[a.tenant.payments.length - 1] || null;
    return {
      tenantId: a.tenant.id,
      name: a.tenant.name,
      room: a.tenant.room ? `${a.tenant.room.roomNumber} — ${a.tenant.room.property.name}` : null,
      lastPaymentStatus: last?.status || "NO_PAYMENTS",
      lastPaymentDate: last?.datePaid || null,
      outstanding: a.outstanding,
      accountStatus: a.accountStatus,
      isOverdue: a.isOverdue,
    };
  });
  // Everything owed across the portfolio (former tenants included).
  const totalOutstanding = Math.round(portfolio.accounts.reduce((s, a) => s + a.outstanding, 0) * 100) / 100;

  return { ...summarizePayments(payments), tenantsInArrears: inArrears, totalOutstanding };
}

// Occupancy across all properties, grouped by ownership type (Organization vs. Personal).
async function getDashboard(req, res, next) {
  try {
    const properties = await prisma.property.findMany({
      where: { landlordId: req.landlordId },
      include: { rooms: { select: { status: true } } },
    });

    const byOwnership = { ORGANIZATION: emptyBucket(), PERSONAL: emptyBucket() };
    const overall = emptyBucket();

    for (const property of properties) {
      const bucket = byOwnership[property.ownershipType];
      bucket.totalProperties += 1;
      overall.totalProperties += 1;

      for (const room of property.rooms) {
        bucket.totalRooms += 1;
        overall.totalRooms += 1;
        if (room.status === "OCCUPIED") {
          bucket.occupiedRooms += 1;
          overall.occupiedRooms += 1;
        } else {
          bucket.vacantRooms += 1;
          overall.vacantRooms += 1;
        }
      }
    }

    for (const bucket of [byOwnership.ORGANIZATION, byOwnership.PERSONAL, overall]) {
      bucket.occupancyRate = bucket.totalRooms > 0 ? Math.round((bucket.occupiedRooms / bucket.totalRooms) * 1000) / 10 : 0;
    }

    const [openComplaints, tenantCount, finance] = await Promise.all([
      prisma.complaint.count({ where: { landlordId: req.landlordId, status: "OPEN" } }),
      prisma.tenant.count({ where: { landlordId: req.landlordId } }),
      buildFinanceSummary(req.landlordId),
    ]);

    res.json({
      success: true,
      data: {
        overall,
        byOwnership: { organization: byOwnership.ORGANIZATION, personal: byOwnership.PERSONAL },
        openComplaints,
        totalTenants: tenantCount,
        finance,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getDashboard };
