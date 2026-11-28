// Branded A4 PDFs: payment receipt, rent invoice and tenant account statement.
// Burgundy / cream / gold to match RentaFlow, built with pdfkit from real
// database records only.
const fs = require("fs");
const path = require("path");
const PDFKit = require("pdfkit");
const { frequencyLabel } = require("./rentFrequency");

const C = {
  burgundy: "#5C1010",
  deep: "#2B0808",
  gold: "#D4A017",
  goldDark: "#8C670C",
  goldSoft: "#F3D9A0",
  cream: "#FBF7F0",
  creamDeep: "#F6EEDD",
  border: "#E8DFCF",
  text: "#2A1414",
  muted: "#6B5E55",
  green: "#1F6B3A",
  greenBg: "#E3F2E7",
  amber: "#6B4E00",
  amberBg: "#FFF1CC",
  red: "#8A1C1C",
  redBg: "#FBE6E6",
};

const PAGE = { w: 595.28, h: 841.89, left: 48, right: 48, footer: 58 };
const CONTENT_W = PAGE.w - PAGE.left - PAGE.right;

// Noto fonts include the Naira sign; fall back to built-ins (and "NGN")
// if the font files are ever missing so documents still generate.
const FONT_DIR = path.join(__dirname, "..", "..", "assets", "fonts");
const FONT_FILES = {
  body: "NotoSans-Regular.ttf",
  semi: "NotoSans-SemiBold.ttf",
  bold: "NotoSans-Bold.ttf",
  display: "NotoSerif-Bold.ttf",
};
const FALLBACK = { body: "Helvetica", semi: "Helvetica-Bold", bold: "Helvetica-Bold", display: "Times-Bold" };
let fontsAvailable = null;
function haveFonts() {
  if (fontsAvailable === null) {
    fontsAvailable = Object.values(FONT_FILES).every((f) => fs.existsSync(path.join(FONT_DIR, f)));
  }
  return fontsAvailable;
}

// ---------------------------------------------------------------------------
// Formatting
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" }) : "—");
const money = (n) => {
  const v = Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return haveFonts() ? `₦${v}` : `NGN ${v}`;
};
// Running balances below zero mean the tenant is in credit.
const balanceText = (n) => (n < -0.005 ? `${money(-n)} CR` : money(n));
const receiptNo = (payment) => `#${payment.id.slice(-8).toUpperCase()}`;

// Manual payments carry "Method: X · remarks" in their notes.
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

// Safe for a filename: "Chinedu Eze" -> "Chinedu_Eze"
function fileSafe(name) {
  return (
    String(name || "Tenant")
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "_")
      .slice(0, 60) || "Tenant"
  );
}

// ---------------------------------------------------------------------------
// Ledger: rent charges (debits) and payments (credits) with a running
// balance. Used by the statement, the invoice and the receipt's balance.
//
// Each payment covers a period (coverageStart..coverageEnd). A period's
// charge is the rent; if a payment in it is marked PAID the period is
// settled, so its charge equals what was actually paid (this also handles
// old periods billed at an earlier rent). Periods that lapsed with no
// payment since are charged at the current rent, one per billing cycle.
function buildLedger(tenant, now = new Date()) {
  const room = tenant.room || null;
  const rent = room ? Number(room.rentAmount) : 0;
  const freq = room?.rentFrequency || "YEARLY";
  const payments = [...(tenant.payments || [])].sort((a, b) => new Date(a.datePaid) - new Date(b.datePaid));

  const periods = new Map();
  for (const p of payments) {
    const key = p.coverageStart ? new Date(p.coverageStart).toISOString().slice(0, 10) : `single-${p.id}`;
    if (!periods.has(key)) periods.set(key, { start: p.coverageStart, end: p.coverageEnd, payments: [] });
    periods.get(key).payments.push(p);
  }

  const entries = [];
  const unpaid = [];
  const periodByPayment = new Map();
  for (const period of periods.values()) {
    const credits = period.payments.filter((p) => p.status !== "OWING").reduce((s, p) => s + Number(p.amount), 0);
    const settled = period.payments.some((p) => p.status === "PAID");
    const charge = settled || !room ? credits : Math.max(rent, credits);
    const chargeDate = period.start || period.payments[0].datePaid;
    const label = period.start ? `${fmtDate(period.start)} – ${fmtDate(period.end)}` : fmtDate(chargeDate);
    if (charge > 0) {
      entries.push({ date: chargeDate, kind: "charge", description: `Rent charge: ${label}`, debit: charge, credit: 0 });
    }
    for (const p of period.payments) {
      periodByPayment.set(p.id, { charge, period });
      if (p.status === "OWING") {
        entries.push({ date: p.datePaid, kind: "note", description: `Recorded as owing (${label})`, debit: 0, credit: 0 });
        continue;
      }
      const remark = remarksOf(p);
      entries.push({
        date: p.datePaid,
        kind: "payment",
        description: `Payment received – ${methodOf(p)} · Receipt ${receiptNo(p)}${remark ? ` · ${remark}` : ""}`,
        debit: 0,
        credit: Number(p.amount),
      });
    }
    if (charge - credits > 0.005) {
      unpaid.push({ start: period.start, end: period.end, amount: charge - credits, label: `Unpaid balance (${money(credits)} paid of ${money(charge)})` });
    }
  }

  // Lapsed periods since the last covered one (or since move-in if no payments).
  if (room) {
    const lastEnd = payments.reduce((max, p) => (p.coverageEnd && (!max || new Date(p.coverageEnd) > max) ? new Date(p.coverageEnd) : max), null);
    let start = lastEnd || (payments.length === 0 && tenant.dateCommencement ? new Date(tenant.dateCommencement) : null);
    let guard = 0;
    while (start && start <= now && guard++ < 36) {
      const end = addInterval(start, freq);
      const label = `${fmtDate(start)} – ${fmtDate(end)}`;
      entries.push({ date: start, kind: "charge", description: `Rent charge: ${label} (not yet paid)`, debit: rent, credit: 0 });
      unpaid.push({ start, end, amount: rent, label: `Rent – ${room.roomNumber}` });
      start = end;
    }
  }

  // Oldest first; on the same day the charge comes before the payment.
  const order = { charge: 0, note: 1, payment: 2 };
  entries.sort((a, b) => new Date(a.date) - new Date(b.date) || order[a.kind] - order[b.kind]);
  let balance = 0;
  let totalDebit = 0;
  let totalCredit = 0;
  for (const e of entries) {
    balance += e.debit - e.credit;
    totalDebit += e.debit;
    totalCredit += e.credit;
    e.balance = balance;
  }
  return { entries, unpaid, balance: Math.round(balance * 100) / 100, totalDebit, totalCredit, periodByPayment, rent, freq };
}

// ---------------------------------------------------------------------------
// Drawing helpers
function newDoc(title) {
  const doc = new PDFKit({
    size: "A4",
    margins: { top: 40, bottom: PAGE.footer + 14, left: PAGE.left, right: PAGE.right },
    bufferPages: true,
    info: { Title: title, Author: "RentaFlow", Creator: "RentaFlow" },
  });
  const fonts = haveFonts() ? Object.fromEntries(Object.entries(FONT_FILES).map(([k, f]) => [k, path.join(FONT_DIR, f)])) : FALLBACK;
  for (const [name, src] of Object.entries(fonts)) doc.registerFont(name, src);
  doc.font("body");
  return doc;
}

function toBuffer(doc) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

function logoMark(doc, x, y, size) {
  const s = size / 36;
  doc.save();
  doc.roundedRect(x, y, size, size, 10 * s).fill(C.gold);
  doc.translate(x, y).scale(s);
  doc.path("M9 18 L18 11 L27 18 L27 27 L9 27 Z").lineWidth(2.4).lineJoin("round").strokeColor(C.burgundy).stroke();
  doc.path("M15 27 L15 21 L21 21 L21 27").lineWidth(2.4).strokeColor(C.burgundy).stroke();
  doc.restore();
}

// Full burgundy band on the first page.
function header(doc, { title, number, dateLabel, landlord }) {
  doc.save();
  doc.rect(0, 0, PAGE.w, 122).fill(C.burgundy);
  doc.rect(0, 122, PAGE.w, 4).fill(C.gold);
  logoMark(doc, PAGE.left, 34, 46);

  // Shrink a long name to fit one line, then trim it if still too long.
  doc.fillColor("#FFFFFF").font("display");
  let size = 17;
  let name = landlord.name;
  while (size > 11 && doc.fontSize(size).widthOfString(name) > 250) size -= 0.5;
  while (name.length > 3 && doc.widthOfString(name) > 250) name = name.slice(0, -2).trimEnd() + "…";
  doc.text(name, PAGE.left + 60, 36 + (17 - size) / 2, { width: 260, lineBreak: false });
  doc.font("body").fontSize(8.5).fillColor(C.goldSoft);
  const contact = [landlord.phone, landlord.email].filter(Boolean).join("  ·  ");
  if (contact) doc.text(contact, PAGE.left + 60, 61, { width: 250, ellipsis: true, lineBreak: false });
  doc.fontSize(7.5).fillColor("#E8D3D3").text("Rent records managed with RentaFlow", PAGE.left + 60, 77, { width: 250, lineBreak: false });

  const rx = PAGE.w - PAGE.right - 230;
  doc.font("display").fontSize(24).fillColor(C.gold).text(title, rx, 30, { width: 230, align: "right", lineBreak: false });
  doc.font("semi").fontSize(9.5).fillColor("#FFFFFF").text(number, rx, 64, { width: 230, align: "right", lineBreak: false });
  doc.font("body").fontSize(8.5).fillColor(C.goldSoft).text(dateLabel, rx, 80, { width: 230, align: "right", lineBreak: false });
  doc.restore();
  doc.fillColor(C.text);
  return 150;
}

// Slim header on continuation pages.
function continuationHeader(doc, { title, landlord }) {
  doc.save();
  doc.rect(0, 0, PAGE.w, 46).fill(C.burgundy);
  doc.rect(0, 46, PAGE.w, 2.5).fill(C.gold);
  logoMark(doc, PAGE.left, 11, 24);
  doc.font("semi").fontSize(10).fillColor("#FFFFFF").text(landlord.name, PAGE.left + 34, 17, { width: 260, ellipsis: true, lineBreak: false });
  doc.font("display").fontSize(11).fillColor(C.gold).text(`${title} (continued)`, PAGE.w - PAGE.right - 230, 16, { width: 230, align: "right", lineBreak: false });
  doc.restore();
  doc.fillColor(C.text);
  return 68;
}

function label(doc, text, x, y, width) {
  doc.font("bold").fontSize(7).fillColor(C.goldDark).text(text.toUpperCase(), x, y, { width, characterSpacing: 0.8, lineBreak: false });
}

// Cream panel with a small gold label and lines of text. Returns its height.
function panel(doc, x, y, width, title, lines, { measureOnly = false } = {}) {
  const pad = 12;
  let h = pad + 12;
  doc.font("body").fontSize(9.5);
  const measured = lines.map((l) => {
    const font = l.strong ? "semi" : "body";
    const size = l.strong ? 11 : 9.5;
    doc.font(font).fontSize(size);
    const lh = doc.heightOfString(l.text || "—", { width: width - pad * 2 });
    return { ...l, font, size, lh };
  });
  h += measured.reduce((s, l) => s + l.lh + 2, 0) + pad - 2;
  if (measureOnly) return h;
  doc.save().roundedRect(x, y, width, h, 8).fillAndStroke(C.cream, C.border).restore();
  label(doc, title, x + pad, y + pad, width - pad * 2);
  let ly = y + pad + 13;
  for (const l of measured) {
    doc.font(l.font).fontSize(l.size).fillColor(l.muted ? C.muted : C.text).text(l.text || "—", x + pad, ly, { width: width - pad * 2 });
    ly += l.lh + 2;
  }
  return h;
}

function twoPanels(doc, y, left, right) {
  const gap = 14;
  const w = (CONTENT_W - gap) / 2;
  const h = Math.max(panel(doc, 0, 0, w, left.title, left.lines, { measureOnly: true }), panel(doc, 0, 0, w, right.title, right.lines, { measureOnly: true }));
  // Equal heights look tidier: draw backgrounds at the taller height.
  doc.save().roundedRect(PAGE.left, y, w, h, 8).fillAndStroke(C.cream, C.border).roundedRect(PAGE.left + w + gap, y, w, h, 8).fillAndStroke(C.cream, C.border).restore();
  drawPanelText(doc, PAGE.left, y, w, left);
  drawPanelText(doc, PAGE.left + w + gap, y, w, right);
  return y + h;
}
function drawPanelText(doc, x, y, width, { title, lines }) {
  const pad = 12;
  label(doc, title, x + pad, y + pad, width - pad * 2);
  let ly = y + pad + 13;
  for (const l of lines) {
    const font = l.strong ? "semi" : "body";
    const size = l.strong ? 11 : 9.5;
    doc.font(font).fontSize(size).fillColor(l.muted ? C.muted : C.text);
    const text = l.text || "—";
    doc.text(text, x + pad, ly, { width: width - pad * 2 });
    ly += doc.heightOfString(text, { width: width - pad * 2 }) + 2;
  }
}

function chip(doc, text, x, y, tone) {
  const tones = { green: [C.greenBg, C.green], amber: [C.amberBg, C.amber], red: [C.redBg, C.red], ink: ["#EEEAE3", "#4A443D"] };
  const [bg, fg] = tones[tone] || tones.ink;
  doc.font("bold").fontSize(8.5);
  const w = doc.widthOfString(text.toUpperCase(), { characterSpacing: 0.6 }) + 20;
  doc.save().roundedRect(x - w, y, w, 20, 10).fill(bg).restore();
  doc.fillColor(fg).text(text.toUpperCase(), x - w, y + 5.2, { width: w, align: "center", characterSpacing: 0.6, lineBreak: false });
  doc.fillColor(C.text);
  return w;
}

// Key/value rows with hairlines.
function detailRows(doc, y, rows) {
  const keyW = 170;
  for (const [i, [k, v, opts = {}]] of rows.entries()) {
    doc.font("body").fontSize(9.5);
    const h = Math.max(doc.heightOfString(String(v), { width: CONTENT_W - keyW - 24 }), 12) + 14;
    if (i % 2 === 0) doc.save().rect(PAGE.left, y, CONTENT_W, h).fill(C.cream).restore();
    doc.font("body").fontSize(9.5).fillColor(C.muted).text(k, PAGE.left + 12, y + 7, { width: keyW - 12 });
    doc
      .font(opts.strong ? "bold" : "semi")
      .fontSize(opts.strong ? 10.5 : 9.5)
      .fillColor(opts.color || C.text)
      .text(String(v), PAGE.left + keyW, y + 7, { width: CONTENT_W - keyW - 12, align: opts.right ? "right" : "left" });
    y += h;
    doc.save().moveTo(PAGE.left, y).lineTo(PAGE.left + CONTENT_W, y).lineWidth(0.5).strokeColor(C.border).stroke().restore();
  }
  return y;
}

// Table with a burgundy header, zebra rows and automatic page breaks.
function table(doc, y, columns, rows, { onNewPage, rowFont = 8.8 } = {}) {
  const pad = 6;
  const drawHead = (top) => {
    doc.save().rect(PAGE.left, top, CONTENT_W, 22).fill(C.burgundy).restore();
    let x = PAGE.left;
    for (const col of columns) {
      doc.font("semi").fontSize(8).fillColor("#FFFFFF").text(col.title, x + pad, top + 7, { width: col.width - pad * 2, align: col.align || "left", lineBreak: false });
      x += col.width;
    }
    return top + 22;
  };
  const bottom = PAGE.h - PAGE.footer - 18;
  y = drawHead(y);
  rows.forEach((row, i) => {
    doc.font("body").fontSize(rowFont);
    const h = Math.max(...columns.map((col, ci) => doc.heightOfString(String(row.cells[ci] ?? ""), { width: col.width - pad * 2 }))) + 12;
    if (y + h > bottom) {
      doc.addPage();
      y = drawHead(onNewPage ? onNewPage() : 50);
    }
    if (row.fill || i % 2 === 1) doc.save().rect(PAGE.left, y, CONTENT_W, h).fill(row.fill || C.cream).restore();
    let x = PAGE.left;
    columns.forEach((col, ci) => {
      const style = row.styles?.[ci] || {};
      doc
        .font(style.font || (row.bold ? "semi" : "body"))
        .fontSize(rowFont)
        .fillColor(style.color || C.text)
        .text(String(row.cells[ci] ?? ""), x + pad, y + 6, { width: col.width - pad * 2, align: col.align || "left" });
      x += col.width;
    });
    y += h;
    doc.save().moveTo(PAGE.left, y).lineTo(PAGE.left + CONTENT_W, y).lineWidth(0.4).strokeColor(C.border).stroke().restore();
  });
  return y;
}

// Total box aligned right: rows of [label, value, {big}]
function totals(doc, y, rows) {
  const w = 250;
  const x = PAGE.left + CONTENT_W - w;
  for (const [k, v, opts = {}] of rows) {
    if (opts.big) {
      doc.save().roundedRect(x, y + 4, w, 34, 6).fill(C.burgundy).restore();
      doc.font("semi").fontSize(9.5).fillColor(C.goldSoft).text(k, x + 12, y + 15, { width: 110, lineBreak: false });
      doc.font("display").fontSize(14).fillColor("#FFFFFF").text(v, x + 110, y + 12, { width: w - 122, align: "right", lineBreak: false });
      y += 42;
    } else {
      doc.font("body").fontSize(9.5).fillColor(C.muted).text(k, x + 12, y + 5, { width: 130, lineBreak: false });
      doc.font("semi").fontSize(9.5).fillColor(opts.color || C.text).text(v, x + 130, y + 5, { width: w - 142, align: "right", lineBreak: false });
      y += 20;
      doc.save().moveTo(x, y).lineTo(x + w, y).lineWidth(0.4).strokeColor(C.border).stroke().restore();
    }
  }
  return y;
}

function footers(doc, landlord) {
  const range = doc.bufferedPageRange();
  const generated = new Date().toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    // Writing inside the bottom margin would otherwise start a new page.
    const saved = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = PAGE.h - PAGE.footer + 10;
    doc.save().moveTo(PAGE.left, y).lineTo(PAGE.w - PAGE.right, y).lineWidth(0.6).strokeColor(C.gold).stroke().restore();
    doc.font("body").fontSize(7.5).fillColor(C.muted);
    doc.text(`Issued by ${landlord.name} · Generated ${generated} · Computer-generated document`, PAGE.left, y + 8, { width: CONTENT_W - 90, lineBreak: false, ellipsis: true });
    doc.font("semi").text(`Page ${i - range.start + 1} of ${range.count}`, PAGE.w - PAGE.right - 90, y + 8, { width: 90, align: "right", lineBreak: false });
    doc.page.margins.bottom = saved;
  }
}

function signature(doc, y, caption) {
  if (y > PAGE.h - PAGE.footer - 90) {
    doc.addPage();
    y = 60;
  }
  const x = PAGE.left + CONTENT_W - 200;
  doc.save().moveTo(x, y + 40).lineTo(x + 200, y + 40).lineWidth(0.8).strokeColor(C.text).stroke().restore();
  doc.font("semi").fontSize(9).fillColor(C.text).text("Authorised signature", x, y + 46, { width: 200, align: "center" });
  doc.font("body").fontSize(8).fillColor(C.muted).text(caption, x, y + 59, { width: 200, align: "center" });
  return y + 80;
}

function tenantLines(tenant) {
  return [
    { text: tenant.businessName ? `${tenant.name} (${tenant.businessName})` : tenant.name, strong: true },
    { text: tenant.phone ? `Phone: ${tenant.phone}` : "Phone: not provided", muted: !tenant.phone },
    ...(tenant.email ? [{ text: tenant.email, muted: true }] : []),
  ];
}
function propertyLines(tenant) {
  if (!tenant.room) return [{ text: "No room assigned", muted: true }];
  return [
    { text: tenant.room.property.name, strong: true },
    { text: tenant.room.property.address || "", muted: true },
    { text: `${tenant.occupantType === "SHOP_OWNER" ? "Shop/Unit" : "Room"}: ${tenant.room.roomNumber}` },
  ];
}

// ---------------------------------------------------------------------------
// RECEIPT
function renderReceipt({ tenant, payment, landlord, receiptIndex }) {
  const doc = newDoc(`Receipt ${receiptNo(payment)}`);
  const out = toBuffer(doc);
  const ledger = buildLedger(tenant);

  let y = header(doc, { title: "RECEIPT", number: `Receipt No. ${receiptNo(payment)}`, dateLabel: `Issued ${fmtDate(new Date())}`, landlord });
  y = twoPanels(doc, y, { title: "Received from", lines: tenantLines(tenant) }, { title: "Property", lines: propertyLines(tenant) }) + 18;

  // Amount hero
  const tone = payment.status === "PAID" ? "green" : payment.status === "PARTIAL" ? "amber" : "red";
  const statusText = payment.status === "PAID" ? "Paid in full" : payment.status === "PARTIAL" ? "Part payment" : "Owing";
  doc.save().roundedRect(PAGE.left, y, CONTENT_W, 74, 10).fillAndStroke("#FFFFFF", C.border).restore();
  doc.save().rect(PAGE.left, y, 5, 74).fill(C.gold).restore();
  label(doc, "Amount paid", PAGE.left + 20, y + 14, 200);
  doc.font("display").fontSize(28).fillColor(C.burgundy).text(money(payment.status === "OWING" ? 0 : payment.amount), PAGE.left + 20, y + 26, { width: 330, lineBreak: false });
  chip(doc, statusText, PAGE.left + CONTENT_W - 16, y + 27, tone);
  y += 74 + 18;

  const info = ledger.periodByPayment.get(payment.id);
  let periodBalance = null;
  if (info) {
    const paidUpToThis = info.period.payments
      .filter((p) => p.status !== "OWING" && new Date(p.datePaid) <= new Date(payment.datePaid))
      .reduce((s, p) => s + Number(p.amount), 0);
    periodBalance = Math.max(info.charge - paidUpToThis, 0);
  }
  const period = payment.coverageStart ? `${fmtDate(payment.coverageStart)} – ${fmtDate(payment.coverageEnd)}` : "—";
  const rentText = tenant.room ? `Rent ${frequencyLabel(tenant.room.rentFrequency) === "year" ? "(yearly)" : `(per ${frequencyLabel(tenant.room.rentFrequency)})`}` : "Rent";
  const remark = remarksOf(payment);

  y = detailRows(doc, y, [
    ["Receipt number", receiptNo(payment)],
    ["Payment date", fmtDate(payment.datePaid)],
    ["Payment method", methodOf(payment)],
    ["Description", `${rentText} for ${period}${remark ? ` — ${remark}` : ""}`],
    ["Amount paid", money(payment.status === "OWING" ? 0 : payment.amount), { strong: true }],
    ...(periodBalance !== null ? [["Balance left for this period", money(periodBalance), { color: periodBalance > 0 ? C.red : C.green }]] : []),
    ["Total outstanding (as of today)", money(Math.max(ledger.balance, 0)), { strong: true, color: ledger.balance > 0 ? C.red : C.green }],
  ]);

  y += 18;
  doc.font("body").fontSize(9.5).fillColor(C.text).text(
    `Received with thanks from ${tenant.name}. ${receiptIndex ? `This is receipt ${receiptIndex} for this tenant. ` : ""}Please keep this receipt for your records.`,
    PAGE.left,
    y,
    { width: CONTENT_W - 220 }
  );
  signature(doc, y - 6, landlord.name);

  footers(doc, landlord);
  doc.end();
  return out;
}

// ---------------------------------------------------------------------------
// INVOICE
function renderInvoice({ tenant, landlord, status, invoiceNo }) {
  const doc = newDoc(`Invoice ${invoiceNo}`);
  const out = toBuffer(doc);
  const ledger = buildLedger(tenant);
  const room = tenant.room;
  const rent = Number(room.rentAmount);

  let y = header(doc, { title: "INVOICE", number: `Invoice No. ${invoiceNo}`, dateLabel: `Issued ${fmtDate(new Date())}`, landlord });
  y = twoPanels(doc, y, { title: "Bill to", lines: tenantLines(tenant) }, { title: "Property", lines: propertyLines(tenant) }) + 16;

  // Items: everything still unpaid; if nothing is owed, the next rent period.
  let items = ledger.unpaid.map((u) => ({ description: u.label, period: u.start ? `${fmtDate(u.start)} – ${fmtDate(u.end)}` : "—", amount: u.amount }));
  let dueDate = status.nextDueDate;
  let advance = false;
  if (!items.length) {
    advance = true;
    const start = status.nextDueDate ? new Date(status.nextDueDate) : new Date();
    const end = addInterval(start, room.rentFrequency);
    items = [{ description: `Rent – ${room.roomNumber} (next period)`, period: `${fmtDate(start)} – ${fmtDate(end)}`, amount: rent }];
    dueDate = start;
  }
  // Same due date and overdue rule as the dashboard (end of the period
  // last paid for); a part-paid current period is due, not overdue.
  const total = items.reduce((s, i) => s + i.amount, 0);
  const days = dueDate ? Math.ceil((new Date(dueDate) - new Date()) / 86400000) : null;
  const overdue = !advance && Boolean(status.isOverdue);

  // Summary strip: due date + status
  doc.save().roundedRect(PAGE.left, y, CONTENT_W, 52, 8).fillAndStroke("#FFFFFF", C.border).restore();
  const cols = [
    ["Rent", `${money(rent)} / ${frequencyLabel(room.rentFrequency)}`],
    ["Due date", fmtDate(dueDate)],
    ["Outstanding balance", money(Math.max(ledger.balance, 0))],
  ];
  const colW = 124;
  cols.forEach(([k, v], i) => {
    const x = PAGE.left + 14 + i * colW;
    label(doc, k, x, y + 11, colW - 8);
    doc.font("semi").fontSize(10.5).fillColor(C.text).text(v, x, y + 25, { width: colW - 8, lineBreak: false });
  });
  const statusRight = PAGE.left + CONTENT_W - 12;
  doc.font("bold").fontSize(7).fillColor(C.goldDark).text("STATUS", statusRight - 100, y + 11, { width: 100, align: "right", characterSpacing: 0.8, lineBreak: false });
  const dueText =
    overdue && days !== null
      ? `Overdue ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"}`
      : advance
        ? "Upcoming"
        : days !== null && days >= 0
          ? `Due in ${days} day${days === 1 ? "" : "s"}`
          : "Due now";
  chip(doc, dueText, statusRight, y + 23, overdue ? "red" : advance ? "green" : "amber");
  y += 52 + 18;

  y = table(
    doc,
    y,
    [
      { title: "Description", width: 220 },
      { title: "Period", width: 150 },
      { title: "Amount", width: CONTENT_W - 370, align: "right" },
    ],
    items.map((i) => ({ cells: [i.description, i.period, money(i.amount)] })),
    { onNewPage: () => continuationHeader(doc, { title: "Invoice", landlord }) }
  );
  y += 12;
  y = totals(doc, y, [
    ["Subtotal", money(total)],
    ["Total payable", money(total), { big: true }],
  ]);

  y += 16;
  const note = advance
    ? `Your rent is fully paid up to ${fmtDate(status.nextDueDate)}. This invoice is for the next period, due on ${fmtDate(dueDate)}.`
    : `Please pay the total above${overdue ? " as soon as possible — this rent is overdue" : ` by ${fmtDate(dueDate)}`}. After paying, ask for a receipt from your landlord or their office.`;
  doc.save().roundedRect(PAGE.left, y, CONTENT_W, 46, 8).fill(C.creamDeep).restore();
  label(doc, "Payment note", PAGE.left + 12, y + 9, 200);
  doc.font("body").fontSize(9).fillColor(C.text).text(note, PAGE.left + 12, y + 21, { width: CONTENT_W - 24 });
  y += 62;
  signature(doc, y, landlord.name);

  footers(doc, landlord);
  doc.end();
  return out;
}

// ---------------------------------------------------------------------------
// STATEMENT
function renderStatement({ tenant, landlord }) {
  const doc = newDoc(`Statement – ${tenant.name}`);
  const out = toBuffer(doc);
  const ledger = buildLedger(tenant);
  const now = new Date();
  const from = ledger.entries[0]?.date || tenant.dateCommencement || tenant.createdAt;

  let y = header(doc, {
    title: "STATEMENT",
    number: `Account statement`,
    dateLabel: `Period ${fmtDate(from)} – ${fmtDate(now)}`,
    landlord,
  });
  const rentLine = tenant.room ? [{ text: `Rent: ${money(tenant.room.rentAmount)} per ${frequencyLabel(tenant.room.rentFrequency)}`, muted: true }] : [];
  y = twoPanels(
    doc,
    y,
    { title: "Tenant", lines: [...tenantLines(tenant), ...(tenant.dateCommencement ? [{ text: `Tenant since ${fmtDate(tenant.dateCommencement)}`, muted: true }] : [])] },
    { title: "Property", lines: [...propertyLines(tenant), ...rentLine] }
  ) + 16;

  // Summary tiles
  const tiles = [
    ["Opening balance", money(0), C.text],
    ["Total charges", money(ledger.totalDebit), C.text],
    ["Total payments", money(ledger.totalCredit), C.green],
    ["Balance due", money(Math.max(ledger.balance, 0)), ledger.balance > 0 ? C.red : C.green],
  ];
  const tw = (CONTENT_W - 30) / 4;
  tiles.forEach(([k, v, color], i) => {
    const x = PAGE.left + i * (tw + 10);
    const last = i === tiles.length - 1;
    doc.save().roundedRect(x, y, tw, 50, 8).fillAndStroke(last ? C.burgundy : C.cream, last ? C.burgundy : C.border).restore();
    doc.font("bold").fontSize(6.8).fillColor(last ? C.goldSoft : C.goldDark).text(k.toUpperCase(), x + 10, y + 10, { width: tw - 20, characterSpacing: 0.6, lineBreak: false });
    doc.font("semi").fontSize(10.5).fillColor(last ? "#FFFFFF" : color).text(v, x + 10, y + 26, { width: tw - 20, lineBreak: false, ellipsis: true });
  });
  y += 50 + 18;

  doc.font("display").fontSize(12).fillColor(C.burgundy).text("Transaction history", PAGE.left, y);
  y += 20;

  const cols = [
    { title: "Date", width: 68 },
    { title: "Description", width: 187 },
    { title: "Debit", width: 78, align: "right" },
    { title: "Credit", width: 78, align: "right" },
    { title: "Balance", width: CONTENT_W - 411, align: "right" },
  ];
  const rows = [
    { cells: [fmtDate(from), "Opening balance", "", "", money(0)], styles: { 1: { color: C.muted } } },
    ...ledger.entries.map((e) => ({
      cells: [fmtDate(e.date), e.description, e.debit ? money(e.debit) : "", e.credit ? money(e.credit) : "", balanceText(e.balance)],
      styles: { 3: { color: C.green }, 4: { font: "semi", color: e.balance > 0 ? C.red : C.text } },
    })),
    {
      cells: [fmtDate(now), "Closing balance (amount due)", money(ledger.totalDebit), money(ledger.totalCredit), balanceText(ledger.balance)],
      bold: true,
      fill: C.creamDeep,
      styles: { 4: { font: "bold", color: ledger.balance > 0 ? C.red : C.green } },
    },
  ];
  y = table(doc, y, cols, rows, { onNewPage: () => continuationHeader(doc, { title: "Statement", landlord }) });

  y += 14;
  if (y > PAGE.h - PAGE.footer - 70) {
    doc.addPage();
    y = continuationHeader(doc, { title: "Statement", landlord });
  }
  const closing =
    ledger.balance > 0
      ? `Amount due as of ${fmtDate(now)}: ${money(ledger.balance)}. Please contact your landlord's office if anything on this statement looks wrong.`
      : ledger.balance < 0
        ? `Account in credit by ${money(-ledger.balance)} as of ${fmtDate(now)}.`
        : `Account fully paid up as of ${fmtDate(now)}. Thank you.`;
  doc.save().roundedRect(PAGE.left, y, CONTENT_W, 40, 8).fill(ledger.balance > 0 ? C.redBg : C.greenBg).restore();
  doc.font("semi").fontSize(9.5).fillColor(ledger.balance > 0 ? C.red : C.green).text(closing, PAGE.left + 14, y + 13, { width: CONTENT_W - 28 });

  footers(doc, landlord);
  doc.end();
  return out;
}

// ---------------------------------------------------------------------------
// FINANCIAL REPORT (one tenant, one year or one month) — same figures as the
// Financial Reports tab on the tenant page.
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const PERIODS_PER_YEAR = { MONTHLY: 12, QUARTERLY: 4, YEARLY: 1 };
function lagosParts(d) {
  const [y, m] = new Date(d).toLocaleDateString("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit" }).split("-");
  return { year: Number(y), month: Number(m) - 1 };
}

function financialFigures(tenant, year, month) {
  const room = tenant.room;
  const annual = room ? Number(room.rentAmount) * (PERIODS_PER_YEAR[room.rentFrequency || "YEARLY"] || 1) : 0;
  const all = month === "ALL";
  const inYear = (tenant.payments || []).filter((p) => lagosParts(p.datePaid).year === year);
  const inScope = all ? inYear : inYear.filter((p) => lagosParts(p.datePaid).month === month);
  const byStatus = { PAID: { count: 0, total: 0 }, PARTIAL: { count: 0, total: 0 }, OWING: { count: 0, total: 0 } };
  for (const p of inScope) {
    byStatus[p.status].count += 1;
    byStatus[p.status].total += Number(p.amount);
  }
  const collected = byStatus.PAID.total + byStatus.PARTIAL.total;
  const owing = byStatus.OWING.total;
  const monthly = MONTH_NAMES.map((name, i) => ({
    label: name.slice(0, 3),
    total: inYear.filter((p) => p.status !== "OWING" && lagosParts(p.datePaid).month === i).reduce((s, p) => s + Number(p.amount), 0),
  }));
  return {
    expected: all ? annual : annual / 12,
    collected,
    owing,
    rate: collected + owing > 0 ? Math.round((collected / (collected + owing)) * 1000) / 10 : 0,
    byStatus,
    monthly,
    payments: [...inScope].sort((a, b) => new Date(a.datePaid) - new Date(b.datePaid)),
  };
}

function barChart(doc, y, series, highlight) {
  const h = 166;
  const top = y + 44;
  const chartH = h - 70;
  const max = Math.max(...series.map((s) => s.total), 1);
  doc.save().roundedRect(PAGE.left, y, CONTENT_W, h, 10).fillAndStroke("#FFFFFF", C.border).restore();
  label(doc, "Collections by month", PAGE.left + 14, y + 11, 300);
  const slot = (CONTENT_W - 28) / series.length;
  const barW = Math.min(24, slot - 10);
  series.forEach((s, i) => {
    const x = PAGE.left + 14 + i * slot + (slot - barW) / 2;
    const bh = s.total > 0 ? Math.max((s.total / max) * chartH, 3) : 0;
    doc.save().rect(x, top + chartH - 1, barW, 1).fill(C.border).restore();
    if (bh) doc.save().roundedRect(x, top + chartH - bh, barW, bh, 3).fill(i === highlight ? C.gold : C.burgundy).restore();
    doc.font(i === highlight ? "bold" : "body").fontSize(7.5).fillColor(C.muted).text(s.label, x - 6, top + chartH + 5, { width: barW + 12, align: "center", lineBreak: false });
    if (s.total > 0) {
      const short = s.total >= 1e6 ? `${(s.total / 1e6).toFixed(s.total % 1e6 ? 1 : 0)}M` : s.total >= 1e3 ? `${Math.round(s.total / 1e3)}k` : String(Math.round(s.total));
      doc.font("semi").fontSize(6.8).fillColor(C.text).text(short, x - 8, top + chartH - bh - 10, { width: barW + 16, align: "center", lineBreak: false });
    }
  });
  return y + h;
}

function renderFinancialReport({ tenant, landlord, year, month }) {
  const all = month === "ALL";
  const periodText = all ? `January – December ${year}` : `${MONTH_NAMES[month]} ${year}`;
  const doc = newDoc(`Financial report – ${tenant.name} – ${periodText}`);
  const out = toBuffer(doc);
  const f = financialFigures(tenant, year, month);

  let y = header(doc, { title: "REPORT", number: `Financial report · ${all ? year : `${MONTH_NAMES[month].slice(0, 3)} ${year}`}`, dateLabel: `Issued ${fmtDate(new Date())}`, landlord });
  const rentLine = tenant.room ? [{ text: `Rent: ${money(tenant.room.rentAmount)} per ${frequencyLabel(tenant.room.rentFrequency)}`, muted: true }] : [];
  y = twoPanels(doc, y, { title: "Tenant", lines: [...tenantLines(tenant), { text: `Report period: ${periodText}`, muted: true }] }, { title: "Property", lines: [...propertyLines(tenant), ...rentLine] }) + 16;

  const tiles = [
    ["Total expected", money(f.expected), C.text, false],
    ["Total collected", money(f.collected), C.green, false],
    ["Outstanding", money(f.owing), f.owing > 0 ? C.red : C.text, false],
    ["Collection rate", `${f.rate}%`, "#FFFFFF", true],
  ];
  const tw = (CONTENT_W - 30) / 4;
  tiles.forEach(([k, v, color, dark], i) => {
    const x = PAGE.left + i * (tw + 10);
    doc.save().roundedRect(x, y, tw, 50, 8).fillAndStroke(dark ? C.burgundy : C.cream, dark ? C.burgundy : C.border).restore();
    doc.font("bold").fontSize(6.8).fillColor(dark ? C.goldSoft : C.goldDark).text(k.toUpperCase(), x + 10, y + 10, { width: tw - 20, characterSpacing: 0.6, lineBreak: false });
    doc.font("semi").fontSize(10.5).fillColor(color).text(v, x + 10, y + 26, { width: tw - 20, lineBreak: false, ellipsis: true });
  });
  y += 50 + 16;

  y = barChart(doc, y, f.monthly, all ? -1 : month) + 16;

  doc.font("display").fontSize(12).fillColor(C.burgundy).text("Payment status", PAGE.left, y);
  y += 20;
  const statusRows = [
    ["Paid in full", f.byStatus.PAID, C.green],
    ["Part payments", f.byStatus.PARTIAL, C.amber],
    ["Recorded as owing", f.byStatus.OWING, C.red],
  ];
  y = table(
    doc,
    y,
    [
      { title: "Status", width: 220 },
      { title: "Number of records", width: 130, align: "right" },
      { title: "Amount", width: CONTENT_W - 350, align: "right" },
    ],
    statusRows.map(([name, s, color]) => ({ cells: [name, String(s.count), money(s.total)], styles: { 0: { font: "semi", color } } })),
    { onNewPage: () => continuationHeader(doc, { title: "Financial report", landlord }) }
  );
  y += 18;

  if (y > PAGE.h - PAGE.footer - 120) {
    doc.addPage();
    y = continuationHeader(doc, { title: "Financial report", landlord });
  }
  doc.font("display").fontSize(12).fillColor(C.burgundy).text(`Payments in ${periodText}`, PAGE.left, y);
  y += 20;
  if (!f.payments.length) {
    doc.save().roundedRect(PAGE.left, y, CONTENT_W, 36, 8).fill(C.cream).restore();
    doc.font("body").fontSize(9.5).fillColor(C.muted).text("No payments were recorded in this period.", PAGE.left + 14, y + 12, { width: CONTENT_W - 28 });
    y += 36;
  } else {
    const STATUS = { PAID: ["Paid", C.green], PARTIAL: ["Part-paid", C.amber], OWING: ["Owing", C.red] };
    y = table(
      doc,
      y,
      [
        { title: "Date", width: 76 },
        { title: "Receipt", width: 84 },
        { title: "Method", width: 110 },
        { title: "Period covered", width: 128 },
        { title: "Amount", width: CONTENT_W - 398, align: "right" },
      ],
      [
        ...f.payments.map((p) => ({
          cells: [
            fmtDate(p.datePaid),
            receiptNo(p),
            `${methodOf(p)} · ${STATUS[p.status][0]}`,
            p.coverageStart ? `${fmtDate(p.coverageStart)} – ${fmtDate(p.coverageEnd)}` : "—",
            money(p.amount),
          ],
          styles: { 4: { font: "semi", color: STATUS[p.status][1] } },
        })),
        { cells: ["", "", "", "Total collected", money(f.collected)], bold: true, fill: C.creamDeep, styles: { 4: { font: "bold", color: C.green } } },
      ],
      { onNewPage: () => continuationHeader(doc, { title: "Financial report", landlord }) }
    );
  }

  footers(doc, landlord);
  doc.end();
  return out;
}

module.exports = { renderReceipt, renderInvoice, renderStatement, renderFinancialReport, buildLedger, fileSafe, receiptNo, MONTH_NAMES };
