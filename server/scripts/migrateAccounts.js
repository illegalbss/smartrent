// One-off, safe to re-run: brings existing data in line with the accounts
// rules (services/accounts.js).
//  1. Units in Commercial properties become stores (unitType COMMERCIAL).
//  2. Tenants with no payments on record and no account start date start
//     being charged from today (or their move-in date if that's later), so
//     tenants moved onto RentaFlow don't show invented years of debt. Old
//     debts can then be entered per tenant as "balance brought forward".
// Run: node scripts/migrateAccounts.js
require("dotenv").config();
const prisma = require("../src/config/prisma");

async function main() {
  const rooms = await prisma.room.updateMany({
    where: { unitType: "RESIDENTIAL", property: { propertyType: "COMMERCIAL" } },
    data: { unitType: "COMMERCIAL" },
  });
  console.log(`Units marked as stores: ${rooms.count}`);

  const shopOwners = await prisma.tenant.updateMany({
    where: { room: { unitType: "COMMERCIAL" }, occupantType: { not: "SHOP_OWNER" } },
    data: { occupantType: "SHOP_OWNER" },
  });
  console.log(`Tenants relabelled as shop owners: ${shopOwners.count}`);

  const today = new Date(new Date().toISOString().slice(0, 10));
  const tenants = await prisma.tenant.findMany({
    where: { accountStartDate: null, payments: { none: {} } },
    select: { id: true, dateCommencement: true },
  });
  for (const t of tenants) {
    const moveIn = t.dateCommencement ? new Date(t.dateCommencement) : null;
    await prisma.tenant.update({ where: { id: t.id }, data: { accountStartDate: moveIn && moveIn > today ? moveIn : today } });
  }
  console.log(`Tenants given an account start date: ${tenants.length}`);
}

main()
  .catch((err) => {
    console.error("Migration failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
