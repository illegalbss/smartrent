// One set of accounting rules for the whole app. Every figure — a tenant's
// balance, a property account, the stores account, the general account, the
// dashboard and the PDFs — comes from the same per-tenant ledger built from
// real payment records, so the totals always reconcile.
//
// Rules
// - Each payment covers a rent period. A period's charge is the rent; if any
//   payment in it is marked PAID the period is settled and its charge equals
//   what was paid (this also keeps old periods billed at an earlier rent).
// - Rent keeps being charged, one period at a time, from the end of the last
//   period paid for — or from the tenant's account start date (old tenants
//   moved onto RentaFlow) — up to today. Every missed period counts.
// - An old debt can be carried in as an opening balance (brought forward).
// - Each entry remembers its unit, so a property keeps the history of
//   tenants who have since left.
// - Money received and rent charged are separate, so a reporting period can
//   show brought forward + charged − received = closing balance, and an old
//   debt is never counted as new rent.

const MAX_LAPSED = 36;
const tz = "Africa/Lagos";

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: tz }) : "—");
const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const receiptNo = (payment) => `#${payment.id.slice(-8).toUpperCase()}`;
const round2 = (n) => Math.round(n * 100) / 100;

// Older records may hold just the method word (e.g. "Cash").
const PLAIN_METHOD = /^(cash|bank transfer|transfer|pos|cheque|check|mobile money|ussd|bank deposit)$/i;
function methodOf(p) {
  if (p.source === "PAYSTACK") return "Online (Paystack)";
  const m = /^Method:\s*([^·]+)/.exec(p.notes || "");
  if (m) return m[1].trim();
  const plain = (p.notes || "").trim();
  return PLAIN_METHOD.test(plain) ? plain.charAt(0).toUpperCase() + plain.slice(1) : "Not specified";
}
function remarksOf(p) {
  const rest = (p.notes || "").replace(/^Method:\s*[^·]+(·\s*)?/, "").trim();
  return PLAIN_METHOD.test(rest) ? "" : rest;
}

function addInterval(date, frequency) {
  const r = new Date(date);
  if (frequency === "MONTHLY") r.setMonth(r.getMonth() + 1);
  else if (frequency === "QUARTERLY") r.setMonth(r.getMonth() + 3);
  else r.setFullYear(r.getFullYear() + 1);
  return r;
}

// tenant: { room, roomId, payments[], accountStartDate, openingBalance, openingBalanceNote, dateCommencement, createdAt }
function buildLedger(tenant, now = new Date()) {
  const room = tenant.room || null;
  const rent = room ? Number(room.rentAmount) : 0;
  const freq = room?.rentFrequency || "YEARLY";
  const payments = [...(tenant.payments || [])].sort((a, b) => new Date(a.datePaid) - new Date(b.datePaid));
  const entries = [];
  const unpaid = [];
  const periodByPayment = new Map();

  // Old debt carried in.
  const opening = Number(tenant.openingBalance || 0);
  const openingDate = tenant.accountStartDate || tenant.dateCommencement || tenant.createdAt || now;
  if (opening > 0) {
    entries.push({
      date: openingDate,
      kind: "opening",
      description: `Balance brought forward${tenant.openingBalanceNote ? ` – ${tenant.openingBalanceNote}` : ""}`,
      debit: opening,
      credit: 0,
      roomId: tenant.roomId || null,
    });
    unpaid.push({ start: openingDate, end: null, amount: opening, label: "Balance brought forward", lapsed: true, roomId: tenant.roomId || null });
  }

  // Periods that have payments.
  const periods = new Map();
  for (const p of payments) {
    const key = p.coverageStart ? new Date(p.coverageStart).toISOString().slice(0, 10) : `single-${p.id}`;
    if (!periods.has(key)) periods.set(key, { start: p.coverageStart, end: p.coverageEnd, payments: [] });
    periods.get(key).payments.push(p);
  }
  for (const period of periods.values()) {
    const roomId = period.payments[0].roomId || null;
    const credits = period.payments.filter((p) => p.status !== "OWING").reduce((s, p) => s + Number(p.amount), 0);
    const settled = period.payments.some((p) => p.status === "PAID");
    const sameRoomRent = room && roomId === tenant.roomId ? rent : null;
    // Unsettled period: charge the rent of that unit if it's still theirs,
    // otherwise (they moved) the most that was owed on record.
    const owingRecorded = period.payments.filter((p) => p.status === "OWING").reduce((s, p) => s + Number(p.amount), 0);
    const charge = settled ? credits : Math.max(sameRoomRent ?? 0, credits + owingRecorded, credits);
    const chargeDate = period.start || period.payments[0].datePaid;
    const label = period.start ? `${fmtDate(period.start)} – ${fmtDate(period.end)}` : fmtDate(chargeDate);
    if (charge > 0) entries.push({ date: chargeDate, kind: "charge", description: `Rent charge: ${label}`, debit: charge, credit: 0, roomId, periodStart: period.start, periodEnd: period.end });
    for (const p of period.payments) {
      periodByPayment.set(p.id, { charge, period });
      if (p.status === "OWING") {
        entries.push({ date: p.datePaid, kind: "note", description: `Recorded as owing (${label})`, debit: 0, credit: 0, roomId: p.roomId || roomId });
        continue;
      }
      const remark = remarksOf(p);
      entries.push({
        date: p.datePaid,
        kind: "payment",
        description: `Payment received – ${methodOf(p)} · Receipt ${receiptNo(p)}${remark ? ` · ${remark}` : ""}`,
        debit: 0,
        credit: Number(p.amount),
        roomId: p.roomId || roomId,
        paymentId: p.id,
      });
    }
    if (charge - credits > 0.005) {
      unpaid.push({ start: period.start, end: period.end, amount: charge - credits, label: `Unpaid balance (${naira(credits)} paid of ${naira(charge)})`, lapsed: false, roomId });
    }
  }

  // Lapsed periods: only while the tenant still has a unit.
  let nextChargeDate = null;
  if (room) {
    const lastEnd = payments.reduce((max, p) => (p.coverageEnd && (!max || new Date(p.coverageEnd) > max) ? new Date(p.coverageEnd) : max), null);
    const accountStart = tenant.accountStartDate ? new Date(tenant.accountStartDate) : null;
    let start;
    if (lastEnd && accountStart) start = lastEnd > accountStart ? lastEnd : accountStart;
    else start = lastEnd || accountStart || (tenant.dateCommencement ? new Date(tenant.dateCommencement) : tenant.createdAt ? new Date(tenant.createdAt) : null);
    let guard = 0;
    while (start && start <= now && guard++ < MAX_LAPSED) {
      const end = addInterval(start, freq);
      const label = `${fmtDate(start)} – ${fmtDate(end)}`;
      entries.push({ date: start, kind: "charge", description: `Rent charge: ${label} (not yet paid)`, debit: rent, credit: 0, roomId: tenant.roomId, periodStart: start, periodEnd: end, lapsed: true });
      unpaid.push({ start, end, amount: rent, label: `Rent – ${room.roomNumber}`, lapsed: true, roomId: tenant.roomId });
      start = end;
    }
    nextChargeDate = start;
  }

  const order = { opening: 0, charge: 1, note: 2, payment: 3 };
  entries.sort((a, b) => new Date(a.date) - new Date(b.date) || order[a.kind] - order[b.kind]);
  let balance = 0;
  let totalDebit = 0;
  let totalCredit = 0;
  for (const e of entries) {
    balance += e.debit - e.credit;
    totalDebit += e.debit;
    totalCredit += e.credit;
    e.balance = round2(balance);
  }
  return { entries, unpaid, balance: round2(balance), totalDebit: round2(totalDebit), totalCredit: round2(totalCredit), periodByPayment, rent, freq, nextChargeDate };
}

// Brought forward / charged / received / closing for a reporting period.
// Pass roomIds to limit to one property's (or store's) units.
function periodSummary(entries, { from = null, to = null, roomIds = null } = {}) {
  const inScope = roomIds ? entries.filter((e) => e.roomId && roomIds.has(e.roomId)) : entries;
  let broughtForward = 0;
  let charged = 0;
  let received = 0;
  for (const e of inScope) {
    const d = new Date(e.date);
    if (from && d < from) broughtForward += e.debit - e.credit;
    else if (!to || d <= to) {
      charged += e.debit;
      received += e.credit;
    }
  }
  return {
    broughtForward: round2(broughtForward),
    charged: round2(charged),
    received: round2(received),
    closing: round2(broughtForward + charged - received),
  };
}

// Status used everywhere (tenant lists, dashboards, reminders, documents).
// Same shape as the old computeTenantPaymentStatus so screens keep working.
function tenantAccountStatus(tenant, now = new Date()) {
  const ledger = buildLedger(tenant, now);
  const latest = [...(tenant.payments || [])].sort((a, b) => new Date(b.datePaid) - new Date(a.datePaid))[0] || null;
  const outstanding = Math.max(ledger.balance, 0);
  const overdueItems = ledger.unpaid.filter((u) => u.lapsed);
  const overdueFrom = overdueItems.length ? overdueItems.reduce((min, u) => (new Date(u.start) < min ? new Date(u.start) : min), new Date(overdueItems[0].start)) : null;
  const isOverdue = outstanding > 0.005 && Boolean(overdueFrom);
  const nextDueDate = isOverdue ? overdueFrom : ledger.nextChargeDate || latest?.coverageEnd || null;
  const daysUntilDue = nextDueDate ? Math.ceil((new Date(nextDueDate).getTime() - now.getTime()) / 86400000) : null;

  // PAID: nothing owed. PARTIAL: owes, but money came in for the current
  // period. OWING: owes and nothing paid toward it.
  let accountStatus = "PAID";
  if (outstanding > 0.005) accountStatus = ledger.unpaid.some((u) => !u.lapsed) ? "PARTIAL" : "OWING";
  return {
    outstanding: round2(outstanding),
    balance: ledger.balance,
    nextDueDate,
    lastPaymentStatus: latest?.status || null,
    daysUntilDue,
    isOverdue,
    accountStatus,
    ledger,
  };
}

module.exports = { buildLedger, periodSummary, tenantAccountStatus, methodOf, remarksOf, receiptNo, addInterval, fmtDate, naira };
