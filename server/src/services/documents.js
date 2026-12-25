// Branded A4 PDFs: payment receipt, rent invoice and tenant account statement.
// Burgundy / cream / gold to match RentaFlow, built with pdfkit from real
// database records only.
const fs = require("fs");
const path = require("path");
const PDFKit = require("pdfkit");
const { frequencyLabel } = require("./rentFrequency");
// Every balance on a document comes from the shared accounts rules.
const { buildLedger, tenantAccountStatus } = require("./accounts");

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

// Portrait by default; wide registers switch to landscape for one render
// (drawing is synchronous, so renders never overlap).
const PAGE = { w: 595.28, h: 841.89, left: 48, right: 48, footer: 58 };
let CONTENT_W = PAGE.w - PAGE.left - PAGE.right;
function useLayout(landscape) {
  PAGE.w = landscape ? 841.89 : 595.28;
  PAGE.h = landscape ? 595.28 : 841.89;
  CONTENT_W = PAGE.w - PAGE.left - PAGE.right;
}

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
// Drawing helpers
function newDoc(title, { landscape = false } = {}) {
  useLayout(landscape);
  const doc = new PDFKit({
    size: "A4",
    layout: landscape ? "landscape" : "portrait",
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
  doc.font("display").fontSize(11).fillColor(C.gold).text(`${title} (continued)`, PAGE.w - PAGE.right - Math.max(230, CONTENT_W - 320), 16, { width: Math.max(230, CONTENT_W - 320), align: "right", lineBreak: false });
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
  // Money already paid ahead (credit) reduces what is payable.
  const itemsTotal = items.reduce((s, i) => s + i.amount, 0);
  const credit = advance ? Math.max(-ledger.balance, 0) : Math.max(itemsTotal - Math.max(ledger.balance, 0), 0);
  const total = Math.max(itemsTotal - credit, 0);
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
    ["Subtotal", money(itemsTotal)],
    ...(credit > 0.005 ? [["Less: credit on account", money(credit), { color: C.green }]] : []),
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
// TENANT FILE — everything kept about one tenant, like the paper file in a
// cabinet: profile and photo, identity, next of kin, tenancy terms, the full
// account history and the documents on file.
const DOCUMENT_TYPE_NAMES = {
  REFEREE_FORM: "Referee form",
  TENANCY_AGREEMENT: "Tenancy agreement",
  GOVERNMENT_ID: "Government ID",
  PERSONAL_INFO_SHEET: "Personal information sheet",
  UTILITY_BILL: "Utility bill",
  INSPECTION_REPORT: "Inspection report",
  OTHER: "Other document",
};

function renderTenantFile({ tenant, landlord, photo = null }) {
  const doc = newDoc(`Tenant file – ${tenant.name}`);
  const out = toBuffer(doc);
  const title = "Tenant file";
  const now = new Date();
  const status = tenantAccountStatus(tenant, now);
  const ledger = status.ledger;
  const shop = tenant.occupantType === "SHOP_OWNER";
  const bottom = () => PAGE.h - PAGE.footer - 18;
  const newPage = () => {
    doc.addPage();
    return continuationHeader(doc, { title, landlord });
  };

  let y = header(doc, {
    title: "TENANT FILE",
    number: `File No. TF-${tenant.id.slice(-6).toUpperCase()}`,
    dateLabel: `Printed ${fmtDate(now)}`,
    landlord,
  });

  // --- Profile card: photo, name, status ---------------------------------
  const cardH = 128;
  doc.save().roundedRect(PAGE.left, y, CONTENT_W, cardH, 10).fillAndStroke(C.cream, C.border).restore();
  doc.save().rect(PAGE.left, y + 10, 4, cardH - 20).fill(C.gold).restore();
  const ph = { x: PAGE.left + 18, y: y + 14, w: 82, h: 100 };
  let photoDrawn = false;
  if (photo) {
    try {
      doc.save().roundedRect(ph.x, ph.y, ph.w, ph.h, 8).clip();
      doc.image(photo, ph.x, ph.y, { cover: [ph.w, ph.h], align: "center", valign: "center" });
      doc.restore();
      photoDrawn = true;
    } catch {
      doc.restore(); // unsupported image format: fall back to initials
    }
  }
  if (!photoDrawn) {
    const initials = tenant.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
    doc.save().roundedRect(ph.x, ph.y, ph.w, ph.h, 8).fill(C.burgundy).restore();
    doc.font("display").fontSize(28).fillColor(C.gold).text(initials, ph.x, ph.y + ph.h / 2 - 18, { width: ph.w, align: "center", lineBreak: false });
  }
  doc.save().roundedRect(ph.x, ph.y, ph.w, ph.h, 8).lineWidth(1).strokeColor(C.gold).stroke().restore();

  const tx = ph.x + ph.w + 18;
  const tw = PAGE.left + CONTENT_W - tx - 14;
  label(doc, shop ? "Shop owner" : "Tenant", tx, y + 18, tw);
  doc.font("display").fontSize(17).fillColor(C.burgundy).text(tenant.name, tx, y + 30, { width: tw - 120, ellipsis: true, lineBreak: false });
  let ly = y + 54;
  const profileLine = (text, muted = true) => {
    doc.font("body").fontSize(9.5).fillColor(muted ? C.muted : C.text).text(text, tx, ly, { width: tw - 10, ellipsis: true, lineBreak: false });
    ly += 15;
  };
  if (tenant.businessName) profileLine(tenant.businessName, false);
  profileLine(tenant.room ? `${tenant.room.property.name} · ${shop ? "Shop/Unit" : "Room"} ${tenant.room.roomNumber}` : "No room assigned");
  profileLine([tenant.phone, tenant.email].filter(Boolean).join("  ·  ") || "No phone or email on file");
  if (tenant.dateCommencement) profileLine(`Tenant since ${fmtDate(tenant.dateCommencement)}`);

  const chipText = status.accountStatus === "PAID" ? (ledger.balance < -0.005 ? "In credit" : "Paid up") : status.accountStatus === "PARTIAL" ? "Part paid" : "Owing";
  chip(doc, chipText, PAGE.left + CONTENT_W - 14, y + 16, status.accountStatus === "PAID" ? "green" : status.accountStatus === "PARTIAL" ? "amber" : "red");
  y += cardH + 18;

  // --- Key/value sections with page breaks --------------------------------
  const section = (heading, rows) => {
    const shown = rows.filter(Boolean);
    if (!shown.length) return;
    // Start a section only if its heading and first two rows fit.
    if (y + 20 + 26 * Math.min(shown.length, 2) > bottom()) y = newPage();
    y = sectionTitle(doc, y, heading, landlord, title);
    const keyW = 170;
    shown.forEach(([k, v, opts = {}], i) => {
      const text = v === null || v === undefined || v === "" ? "Not recorded" : String(v);
      doc.font("semi").fontSize(9.5);
      const h = Math.max(doc.heightOfString(text, { width: CONTENT_W - keyW - 24 }), 12) + 12;
      if (y + h > bottom()) y = newPage();
      if (i % 2 === 0) doc.save().rect(PAGE.left, y, CONTENT_W, h).fill(C.cream).restore();
      doc.font("body").fontSize(9.5).fillColor(C.muted).text(k, PAGE.left + 12, y + 6, { width: keyW - 12 });
      doc.font("semi").fontSize(9.5).fillColor(text === "Not recorded" ? "#A89C92" : opts.color || C.text).text(text, PAGE.left + keyW, y + 6, { width: CONTENT_W - keyW - 12 });
      y += h;
      doc.save().moveTo(PAGE.left, y).lineTo(PAGE.left + CONTENT_W, y).lineWidth(0.4).strokeColor(C.border).stroke().restore();
    });
    y += 16;
  };

  section("Personal details", [
    ["Full name", tenant.name],
    ["Phone", tenant.phone],
    ["Email", tenant.email],
    ["ID type", tenant.idType],
    ["ID number", tenant.idNumber],
    ["Home address", tenant.homeAddress],
    ["State of origin", tenant.stateOfOrigin],
  ]);
  if (shop || tenant.businessName || tenant.cacNumber) {
    section("Business", [
      ["Business name", tenant.businessName],
      ["CAC number", tenant.cacNumber],
    ]);
  }
  section("Next of kin", [
    ["Name", tenant.nextOfKinName],
    ["Phone", tenant.nextOfKinPhone],
  ]);
  const room = tenant.room;
  section("Tenancy", [
    ["Property", room ? room.property.name : "No room assigned"],
    room && ["Address", room.property.address],
    room && [shop ? "Shop/Unit" : "Room", room.roomNumber],
    room && ["Rent", `${money(room.rentAmount)} per ${frequencyLabel(room.rentFrequency)}`],
    ["Start date", tenant.dateCommencement ? fmtDate(tenant.dateCommencement) : null],
    ["Lease ends", tenant.dateExpiration ? fmtDate(tenant.dateExpiration) : null],
    ["Renewal date", tenant.dateRenewal ? fmtDate(tenant.dateRenewal) : null],
    ["Security deposit", tenant.securityDeposit ? money(tenant.securityDeposit) : null],
    tenant.accountStartDate && ["Rent charged from", fmtDate(tenant.accountStartDate)],
    Number(tenant.openingBalance || 0) > 0 && [
      "Balance brought forward",
      `${money(tenant.openingBalance)}${tenant.openingBalanceNote ? ` – ${tenant.openingBalanceNote}` : ""}`,
    ],
    ["Registered", `${fmtDate(tenant.createdAt)}${tenant.registeredByRole ? ` by the ${String(tenant.registeredByRole).toLowerCase()}` : ""}`],
  ]);

  // --- Account ------------------------------------------------------------
  if (y + 140 > bottom()) y = newPage();
  y = sectionTitle(doc, y, "Account summary", landlord, title);
  y = tiles(doc, y, [
    ["Total charged", money(ledger.totalDebit)],
    ["Total paid", money(ledger.totalCredit), C.green],
    ["Payments made", String((tenant.payments || []).length)],
    [ledger.balance < -0.005 ? "In credit" : "Balance due", money(Math.abs(ledger.balance)), null, true],
  ]) + 18;

  y = sectionTitle(doc, y, "Account history", landlord, title);
  const cols = [
    { title: "Date", width: 68 },
    { title: "Description", width: 187 },
    { title: "Charged", width: 78, align: "right" },
    { title: "Paid", width: 78, align: "right" },
    { title: "Balance", width: CONTENT_W - 411, align: "right" },
  ];
  const historyRows = ledger.entries.length
    ? ledger.entries.map((e) => ({
        cells: [fmtDate(e.date), e.description, e.debit ? money(e.debit) : "", e.credit ? money(e.credit) : "", balanceText(e.balance)],
        styles: { 3: { color: C.green }, 4: { font: "semi", color: e.balance > 0 ? C.red : C.text } },
      }))
    : [{ cells: ["", "No charges or payments yet", "", "", money(0)], styles: { 1: { color: C.muted } } }];
  historyRows.push({
    cells: [fmtDate(now), "Closing balance", money(ledger.totalDebit), money(ledger.totalCredit), balanceText(ledger.balance)],
    bold: true,
    fill: C.creamDeep,
    styles: { 4: { font: "bold", color: ledger.balance > 0 ? C.red : C.green } },
  });
  y = table(doc, y, cols, historyRows, { onNewPage: () => continuationHeader(doc, { title, landlord }) }) + 18;

  // --- Documents on file --------------------------------------------------
  if (y + 70 > bottom()) y = newPage();
  y = sectionTitle(doc, y, "Documents on file", landlord, title);
  const files = tenant.documents || [];
  if (files.length) {
    y = table(
      doc,
      y,
      [
        { title: "Document", width: 150 },
        { title: "File name", width: CONTENT_W - 240 },
        { title: "Date added", width: 90, align: "right" },
      ],
      files.map((d) => ({ cells: [DOCUMENT_TYPE_NAMES[d.type] || "Document", d.fileName, fmtDate(d.createdAt)] })),
      { onNewPage: () => continuationHeader(doc, { title, landlord }) }
    ) + 10;
  } else {
    doc.font("body").fontSize(9.5).fillColor(C.muted).text("No documents uploaded yet.", PAGE.left, y);
    y += 22;
  }

  // Two signature lines (landlord and tenant) side by side.
  // The signature block may use the space just above the footer rule.
  if (y + 64 > PAGE.h - PAGE.footer + 4) y = newPage();
  const sw = (CONTENT_W - 40) / 2;
  // Drawing inside the bottom margin would otherwise start a new page.
  const savedBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  [
    ["Landlord / agent", landlord.name],
    ["Tenant", tenant.name],
  ].forEach(([caption, name], i) => {
    const x = PAGE.left + i * (sw + 40);
    doc.save().moveTo(x, y + 34).lineTo(x + sw, y + 34).lineWidth(0.8).strokeColor(C.text).stroke().restore();
    doc.font("semi").fontSize(9).fillColor(C.text).text(caption, x, y + 40, { width: sw, lineBreak: false });
    doc.font("body").fontSize(8).fillColor(C.muted).text(`${name} · Date: ____________`, x, y + 53, { width: sw, ellipsis: true, lineBreak: false });
  });
  doc.page.margins.bottom = savedBottom;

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
  const expected = all ? annual : annual / 12;
  return {
    expected,
    stillToCollect: Math.max(0, expected - collected, owing),
    collected,
    owing,
    rate: expected > 0 ? Math.min(100, Math.round((collected / expected) * 1000) / 10) : collected + owing > 0 ? Math.round((collected / (collected + owing)) * 1000) / 10 : 0,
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
    ["Still to collect", money(f.stillToCollect), f.stillToCollect > 0 ? C.red : C.text, false],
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

// ---------------------------------------------------------------------------
// ACCOUNTS (A4 landscape): general account, property account, stores
// account, and the owing / fully paid / part-payment registers. All from
// services/accountsReport.js, so every total reconciles.
const STATUS_TEXT = { PAID: ["Paid", "#1F6B3A"], PARTIAL: ["Part-paid", "#6B4E00"], OWING: ["Owing", "#8A1C1C"] };
const ACCOUNT_DOCS = {
  general: { title: "ACCOUNT", name: "General account – all properties" },
  property: { title: "ACCOUNT", name: "Property account" },
  stores: { title: "ACCOUNT", name: "Stores account" },
  owing: { title: "REGISTER", name: "Owing tenants register", filter: (r) => r.status === "OWING" && r.balance > 0.005 },
  paid: { title: "REGISTER", name: "Fully paid tenants register", filter: (r) => r.status === "PAID" && !r.former },
  partial: { title: "REGISTER", name: "Part payment register", filter: (r) => r.status === "PARTIAL" },
};

function sectionTitle(doc, y, text, landlord, title) {
  if (y > PAGE.h - PAGE.footer - 90) {
    doc.addPage();
    y = continuationHeader(doc, { title, landlord });
  }
  doc.font("display").fontSize(12).fillColor(C.burgundy).text(text, PAGE.left, y);
  return y + 20;
}

function tiles(doc, y, items) {
  const gap = 10;
  const w = (CONTENT_W - gap * (items.length - 1)) / items.length;
  items.forEach(([k, v, color, dark], i) => {
    const x = PAGE.left + i * (w + gap);
    doc.save().roundedRect(x, y, w, 50, 8).fillAndStroke(dark ? C.burgundy : C.cream, dark ? C.burgundy : C.border).restore();
    doc.font("bold").fontSize(6.6).fillColor(dark ? C.goldSoft : C.goldDark).text(k.toUpperCase(), x + 9, y + 10, { width: w - 18, characterSpacing: 0.5, lineBreak: false, ellipsis: true });
    doc.font("semi").fontSize(10).fillColor(dark ? "#FFFFFF" : color || C.text).text(v, x + 9, y + 26, { width: w - 18, lineBreak: false, ellipsis: true });
  });
  return y + 50;
}

function renderAccountsReport({ report, landlord, type, propertyName }) {
  const def = ACCOUNT_DOCS[type] || ACCOUNT_DOCS.general;
  const docName = type === "property" && propertyName ? `Property account – ${propertyName}` : def.name;
  const doc = newDoc(docName, { landscape: true });
  const out = toBuffer(doc);
  const t = report.totals;
  const periodText = `${fmtDate(report.period.from)} – ${fmtDate(report.period.to)}`;
  const contTitle = def.title === "REGISTER" ? def.name : docName;
  const onNewPage = () => continuationHeader(doc, { title: contTitle, landlord });
  const isRegister = Boolean(def.filter);
  const rows = isRegister ? report.rows.filter(def.filter) : report.rows;
  const single = type === "property";

  let y = header(doc, { title: def.title, number: docName, dateLabel: `Period ${periodText}`, landlord });

  // Summary
  if (single && report.properties[0]) {
    const p = report.properties[0];
    doc.save().roundedRect(PAGE.left, y, CONTENT_W, 40, 8).fillAndStroke(C.cream, C.border).restore();
    label(doc, "Property", PAGE.left + 12, y + 9, 200);
    doc.font("semi").fontSize(10.5).fillColor(C.text).text(`${p.name}  ·  ${p.address || ""}`, PAGE.left + 12, y + 21, { width: CONTENT_W - 24, lineBreak: false, ellipsis: true });
    y += 40 + 12;
  }
  if (isRegister) {
    const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
    y = tiles(doc, y, [
      ["Tenants in register", String(rows.length)],
      ["Previous outstanding", money(sum("previousOutstanding"))],
      ["Rent charged in period", money(sum("charged"))],
      ["Paid in period", money(sum("paid")), C.green],
      ["Balance", money(sum("balance")), null, true],
    ]);
  } else {
    y = tiles(doc, y, [
      [single ? "Units (res / stores)" : "Properties", single ? `${t.totalUnits} (${t.residentialUnits} / ${t.stores})` : String(t.properties)],
      ...(single ? [] : [["Units (res / stores)", `${t.totalUnits} (${t.residentialUnits} / ${t.stores})`]]),
      ["Occupied / vacant", `${t.occupied} / ${t.vacant}`],
      ["Expected rent / year", money(t.expectedAnnual)],
      ["Previous outstanding", money(t.previousOutstanding)],
      ["Rent charged", money(t.charged)],
      ["Collected", money(t.received), C.green],
      ["Outstanding", money(t.outstanding), null, true],
    ]);
    y += 10;
    y = tiles(doc, y, [
      ["Fully paid tenants", String(t.fullyPaid), C.green],
      ["Part-paid tenants", String(t.partial), C.amber],
      ["Tenants owing", String(t.owing), C.red],
      ["Collection rate", `${t.collectionRate}%`],
      ["Payments in period", String(t.paymentsCount)],
    ]);
  }
  y += 16;

  // Property breakdown (general / stores)
  if (!single && !isRegister && report.properties.length) {
    y = sectionTitle(doc, y, "Property breakdown", landlord, contTitle);
    y = table(
      doc,
      y,
      [
        { title: "Property", width: 190 },
        { title: "Units", width: 70, align: "right" },
        { title: "Occupancy", width: 80, align: "right" },
        { title: "Prev. o/s", width: 80, align: "right" },
        { title: "Charged", width: 80, align: "right" },
        { title: "Collected", width: 80, align: "right" },
        { title: "Outstanding", width: 86, align: "right" },
        { title: "Expected / yr", width: CONTENT_W - 666, align: "right" },
      ],
      [
        ...report.properties.map((p) => ({
          cells: [p.name, String(p.totalUnits), `${p.occupied}/${p.totalUnits} · ${p.occupancyRate}%`, money(p.previousOutstanding), money(p.charged), money(p.received), money(p.outstanding), money(p.expectedAnnual)],
          styles: { 5: { color: C.green }, 6: { font: "semi", color: p.outstanding > 0 ? C.red : C.text } },
        })),
        {
          cells: ["Total", String(t.totalUnits), `${t.occupied}/${t.totalUnits} · ${t.occupancyRate}%`, money(t.previousOutstanding), money(t.charged), money(t.received), money(t.outstanding), money(t.expectedAnnual)],
          bold: true,
          fill: C.creamDeep,
        },
      ],
      { onNewPage, rowFont: 8.2 }
    );
    y += 16;
  }

  // Account register
  y = sectionTitle(doc, y, isRegister ? `${def.name} (${rows.length})` : "Tenant account register", landlord, contTitle);
  if (!rows.length) {
    doc.save().roundedRect(PAGE.left, y, CONTENT_W, 34, 8).fill(C.cream).restore();
    doc.font("body").fontSize(9.5).fillColor(C.muted).text("No tenants in this register for the period.", PAGE.left + 14, y + 11);
    y += 34;
  } else {
    const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
    y = table(
      doc,
      y,
      [
        { title: "Tenant", width: 118 },
        { title: single ? "Unit" : "Property · unit", width: 100 },
        { title: "Rent", width: 66, align: "right" },
        { title: "Prev. o/s", width: 66, align: "right" },
        { title: "Charged", width: 66, align: "right" },
        { title: "Total due", width: 66, align: "right" },
        { title: "Paid", width: 66, align: "right" },
        { title: "Balance", width: 70, align: "right" },
        { title: "Status", width: 52 },
        { title: "Next due", width: CONTENT_W - 670 },
      ],
      [
        ...rows.map((r) => {
          const [statusText, statusColor] = STATUS_TEXT[r.status];
          return {
            cells: [
              `${r.tenantName}${r.businessName ? ` (${r.businessName})` : ""}${r.former ? " – left" : ""}`,
              `${single ? "" : `${r.propertyName} · `}${r.roomNumber}${r.unitType === "COMMERCIAL" ? " (store)" : ""}`,
              money(r.rent),
              money(r.previousOutstanding),
              money(r.charged),
              money(r.totalDue),
              money(r.paid),
              r.balance < -0.005 ? `${money(-r.balance)} CR` : money(r.balance),
              statusText,
              r.nextDueDate ? fmtDate(r.nextDueDate) : "—",
            ],
            styles: { 6: { color: C.green }, 7: { font: "semi", color: r.balance > 0.005 ? C.red : C.text }, 8: { font: "semi", color: statusColor } },
          };
        }),
        {
          cells: ["Total", `${rows.length} account${rows.length === 1 ? "" : "s"}`, "", money(sum("previousOutstanding")), money(sum("charged")), money(sum("totalDue")), money(sum("paid")), money(sum("balance")), "", ""],
          bold: true,
          fill: C.creamDeep,
        },
      ],
      { onNewPage, rowFont: 7.8 }
    );
  }
  y += 16;

  // Vacant units (property / stores)
  if (!isRegister && report.vacant.length && type !== "general") {
    y = sectionTitle(doc, y, `Vacant units (${report.vacant.length})`, landlord, contTitle);
    y = table(
      doc,
      y,
      [
        { title: "Property", width: 260 },
        { title: "Unit", width: 200 },
        { title: "Type", width: 120 },
        { title: "Rent", width: CONTENT_W - 580, align: "right" },
      ],
      report.vacant.map((v) => ({ cells: [v.propertyName, v.roomNumber, v.unitType === "COMMERCIAL" ? "Store" : "Residential", `${money(v.rent)} / ${frequencyLabel(v.rentFrequency)}`] })),
      { onNewPage, rowFont: 8.2 }
    );
    y += 16;
  }

  // Payment history
  if (!isRegister) {
    const counted = report.payments.filter((p) => p.counted);
    y = sectionTitle(doc, y, `Payments received in the period (${counted.length})`, landlord, contTitle);
    if (!counted.length) {
      doc.save().roundedRect(PAGE.left, y, CONTENT_W, 34, 8).fill(C.cream).restore();
      doc.font("body").fontSize(9.5).fillColor(C.muted).text("No payments were received in this period.", PAGE.left + 14, y + 11);
    } else {
      table(
        doc,
        y,
        [
          { title: "Date", width: 70 },
          { title: "Tenant", width: 150 },
          { title: single ? "Unit" : "Property · unit", width: 140 },
          { title: "Reference", width: 80 },
          { title: "Method", width: 96 },
          { title: "Recorded by", width: 130 },
          { title: "Amount", width: CONTENT_W - 666, align: "right" },
        ],
        [
          ...counted.map((p) => ({
            cells: [fmtDate(p.date), p.tenantName, `${single ? "" : `${p.propertyName} · `}${p.roomNumber}`, p.reference, p.method, p.recordedBy, money(p.amount)],
            styles: { 6: { font: "semi", color: C.green } },
          })),
          { cells: ["", "Total received", "", "", "", "", money(counted.reduce((s, p) => s + p.amount, 0))], bold: true, fill: C.creamDeep },
        ],
        { onNewPage, rowFont: 8 }
      );
    }
  }

  footers(doc, landlord);
  doc.end();
  return out;
}

// ---------------------------------------------------------------------------
// RentaFlow's own payments report (super admin): landlords' plan payments.
const PLAN_ITEM_TEXT = { BASIC: "Manual plan", ADDON: "Online plan" };
const PLAN_STATUS_TEXT = { PENDING: ["Waiting", "#6B4E00"], CONFIRMED: ["Confirmed", "#1F6B3A"], REJECTED: ["Rejected", "#8A1C1C"] };

function renderBillingReport({ payments, periodLabel }) {
  const issuer = { name: "RentaFlow", phone: null, email: null };
  const title = "Payments Report";
  const doc = newDoc(`RentaFlow payments – ${periodLabel}`);
  const out = toBuffer(doc);
  let y = header(doc, { title, number: periodLabel, dateLabel: `Generated ${fmtDate(new Date())}`, landlord: issuer });

  const confirmed = payments.filter((p) => p.status === "CONFIRMED");
  const sum = (list) => list.reduce((t, p) => t + Number(p.amountPaid || 0), 0);
  y = tiles(doc, y, [
    ["Received (confirmed)", money(sum(confirmed)), null, true],
    ["Manual plans", money(sum(confirmed.filter((p) => p.item === "BASIC")))],
    ["Online plans", money(sum(confirmed.filter((p) => p.item === "ADDON")))],
    ["Waiting to confirm", String(payments.filter((p) => p.status === "PENDING").length)],
  ]);
  y += 22;

  if (!payments.length) {
    doc.font("body").fontSize(10).fillColor(C.muted).text("No payments in this period.", PAGE.left, y);
  } else {
    const w = CONTENT_W;
    const columns = [
      { title: "Paid on", width: w * 0.13 },
      { title: "Landlord", width: w * 0.22 },
      { title: "For", width: w * 0.22 },
      { title: "Sender / code", width: w * 0.16 },
      { title: "Amount", width: w * 0.13, align: "right" },
      { title: "Status", width: w * 0.14 },
    ];
    const rows = payments.map((p) => {
      const [statusText, statusColor] = PLAN_STATUS_TEXT[p.status] || [p.status, C.text];
      return {
        cells: [
          fmtDate(p.paidOn),
          p.landlord?.name || "—",
          `${PLAN_ITEM_TEXT[p.item] || p.item} · ${p.period === "YEAR" ? "1 year" : p.months > 1 ? `${p.months} months` : "1 month"}${p.coversUntil ? `\nUntil ${fmtDate(p.coversUntil)}` : ""}`,
          `${p.senderName}${p.landlord?.billingCode ? `\n${p.landlord.billingCode}` : ""}`,
          money(p.amountPaid),
          statusText,
        ],
        styles: { 5: { font: "semi", color: statusColor } },
      };
    });
    y = table(doc, y, columns, rows, { onNewPage: () => continuationHeader(doc, { title, landlord: issuer }) });
    y += 14;
    if (y > PAGE.h - PAGE.footer - 70) {
      doc.addPage();
      y = continuationHeader(doc, { title, landlord: issuer });
    }
    totals(doc, y, [
      ["Payments listed", String(payments.length)],
      ["Total received", money(sum(confirmed)), { big: true }],
    ]);
  }
  footers(doc, issuer);
  doc.end();
  return out;
}

module.exports = { renderBillingReport, renderReceipt, renderInvoice, renderStatement, renderTenantFile, renderFinancialReport, renderAccountsReport, ACCOUNT_DOCS, buildLedger, fileSafe, receiptNo, MONTH_NAMES };
