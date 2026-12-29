// Everyday RentaFlow emails (invites, receipts, welcome), sent through the
// shared Brevo helper in src/utils/mailer.js. Sending them regularly also
// keeps the Brevo API key in use (Brevo turns off keys unused for 90 days).
//
// Every send here is "fire and forget": the main action (inviting someone,
// recording a payment, signing up) never waits for the email and never fails
// because of it. Problems are only written to the server log.

const { waitUntil } = require("@vercel/functions");
const prisma = require("../config/prisma");
const { sendEmail, isEmailConfigured, escapeHtml } = require("../utils/mailer");

// "Room 4" / "Shop 2", without doubling a number that already says it (same as the app).
const NAMED_UNIT = /^(room|shop|store|flat|unit|apartment|apt|office|stall|suite|block|kiosk)\b/i;
function unitName(roomNumber, isStore) {
  const v = String(roomNumber ?? "").trim();
  if (!v) return isStore ? "Shop" : "Room";
  return NAMED_UNIT.test(v) ? v : `${isStore ? "Shop" : "Room"} ${v}`;
}

function frontendUrl() {
  return (process.env.FRONTEND_URL || process.env.CLIENT_URL || "http://localhost:3000").replace(/\/+$/, "");
}

const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const longDate = (d) => new Date(d).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });

// Start sending without waiting. `build` returns the message (or a promise of
// it, so database lookups also happen in the background), or null to skip.
// On Vercel, waitUntil keeps the function alive until the email is out, even
// though the response has already gone back.
function sendInBackground(kind, build) {
  if (!isEmailConfigured()) {
    console.warn(`[email] ${kind} email not sent: BREVO_API_KEY / MAIL_FROM_EMAIL are not set.`);
    return;
  }
  const job = Promise.resolve()
    .then(build)
    .then((message) => (message && message.to ? sendEmail(message) : null))
    .catch((err) => console.error(`[email] ${kind} email failed:`, err.message));
  try {
    waitUntil(job);
  } catch {
    // Not on Vercel (local server): the promise simply runs on its own.
  }
}

async function landlordNameOf(landlordId) {
  if (!landlordId) return null;
  const l = await prisma.landlord.findUnique({ where: { id: landlordId }, select: { name: true } });
  return l?.name || null;
}

// One branded layout (maroon RentaFlow header) for every email.
// rows: [[label, value], ...] shown as a small table; button: { label, url }.
function layout({ heading, intro = [], rows = [], button, outro = [] }) {
  const p = (t) => `<p style="margin:0 0 12px">${escapeHtml(t)}</p>`;
  const table = rows.length
    ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin:4px 0 16px;background:#faf6f0;border-radius:10px">${rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:8px 12px;color:#6b7280;font-size:13px">${escapeHtml(k)}</td><td style="padding:8px 12px;font-weight:bold;text-align:right">${escapeHtml(v)}</td></tr>`,
        )
        .join("")}</table>`
    : "";
  const btn = button
    ? `<p style="margin:18px 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#5c1010;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:10px">${escapeHtml(button.label)}</a></p>
<p style="margin:0 0 12px;color:#6b7280;font-size:12px">If the button doesn't work, copy this link into your browser:<br><span style="word-break:break-all">${escapeHtml(button.url)}</span></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f6f1f1;padding:24px 12px">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#1f2937">
  <div style="background:#5c1010;color:#ffffff;padding:18px 24px;font-size:20px;font-weight:bold">RentaFlow</div>
  <div style="padding:24px">
    <h1 style="margin:0 0 14px;font-size:18px;color:#5c1010">${escapeHtml(heading)}</h1>
    ${intro.map(p).join("")}${table}${btn}${outro.map((t) => `<p style="margin:0 0 10px;color:#6b7280;font-size:13px">${escapeHtml(t)}</p>`).join("")}
  </div>
</div></body></html>`;
  const text = [
    heading,
    "",
    ...intro,
    ...(rows.length ? ["", ...rows.map(([k, v]) => `${k}: ${v}`)] : []),
    ...(button ? ["", `${button.label}: ${button.url}`] : []),
    ...(outro.length ? ["", ...outro] : []),
    "",
    "RentaFlow",
  ].join("\n");
  return { html, text };
}

// A landlord invited a secretary.
function sendSecretaryInvite({ secretary, landlordId, inviteToken }) {
  if (!secretary?.email || !inviteToken) return;
  sendInBackground("secretary invite", async () => {
    const landlordName = await landlordNameOf(landlordId);
    const url = `${frontendUrl()}/accept-invite?token=${inviteToken}&role=secretary`;
    const { html, text } = layout({
      heading: "You've been invited to RentaFlow",
      intro: [
        `Hi ${secretary.name || "there"},`,
        `${landlordName || "A landlord"} has added you as a secretary on RentaFlow, to help manage their properties.`,
        "Open the link below to set your password and log in.",
      ],
      button: { label: "Accept invite", url },
      outro: ["This link works once. If you weren't expecting this email, you can ignore it."],
    });
    return { to: secretary.email, toName: secretary.name, subject: `${landlordName || "Your landlord"} invited you to RentaFlow`, html, text };
  });
}

// A tenant or shop owner was registered (or given an email later) and can now log in.
function sendTenantInvite({ tenant, inviteToken }) {
  if (!tenant?.email || !inviteToken) return;
  sendInBackground("tenant invite", async () => {
    const landlordName = await landlordNameOf(tenant.landlordId);
    const url = `${frontendUrl()}/accept-invite?token=${inviteToken}&role=tenant`;
    const { html, text } = layout({
      heading: "Your RentaFlow tenant account",
      intro: [
        `Hi ${tenant.name || "there"},`,
        `${landlordName || "Your landlord"} uses RentaFlow to manage rent. You can now see your rent, receipts and notices, and send messages, from your own account.`,
        "Open the link below to set your password and log in.",
      ],
      button: { label: "Set up my account", url },
      outro: ["This link works once. If you weren't expecting this email, you can ignore it."],
    });
    return { to: tenant.email, toName: tenant.name, subject: "Set up your RentaFlow tenant account", html, text };
  });
}

// A payment was recorded for a tenant (by staff, or online). Looks up the
// tenant, landlord and unit itself, in the background.
function sendPaymentReceipt(payment) {
  if (!payment || payment.status === "OWING") return; // OWING: nothing was received
  sendInBackground("receipt", async () => {
    const [tenant, room, landlordName] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: payment.tenantId }, select: { name: true, email: true } }),
      payment.roomId
        ? prisma.room.findUnique({
            where: { id: payment.roomId },
            select: { roomNumber: true, unitType: true, property: { select: { name: true } } },
          })
        : null,
      landlordNameOf(payment.landlordId),
    ]);
    if (!tenant?.email) return null; // only tenants who gave an email
    const unit = room
      ? [room.property?.name, unitName(room.roomNumber, room.unitType === "COMMERCIAL")].filter(Boolean).join(" · ")
      : null;
    const receiptNo = `#${payment.id.slice(-8).toUpperCase()}`;
    const rows = [
      ["Amount", naira(payment.amount)],
      ["Date paid", longDate(payment.datePaid)],
      ...(unit ? [["Property / unit", unit]] : []),
      ["Receipt number", receiptNo],
      ["Landlord", landlordName || "—"],
      ...(payment.status === "PARTIAL" ? [["Status", "Part payment"]] : []),
    ];
    const { html, text } = layout({
      heading: "Payment received",
      intro: [`Hi ${tenant.name || "there"},`, `This is your receipt for a payment of ${naira(payment.amount)}.`],
      rows,
      button: { label: "View my receipts", url: `${frontendUrl()}/login` },
      outro: ["If anything here looks wrong, please contact your landlord."],
    });
    return { to: tenant.email, toName: tenant.name, subject: `Receipt ${receiptNo}: ${naira(payment.amount)} received`, html, text };
  });
}

// A landlord signed up.
function sendLandlordWelcome({ landlord }) {
  if (!landlord?.email) return;
  const { html, text } = layout({
    heading: "Welcome to RentaFlow",
    intro: [
      `Hi ${landlord.name || "there"},`,
      "Your RentaFlow account is ready. Start by adding a property and its rooms or shops, then add your tenants. RentaFlow will keep track of who has paid and who is owing.",
    ],
    button: { label: "Open my dashboard", url: `${frontendUrl()}/login` },
    outro: ["Need help? Use Support inside your dashboard."],
  });
  sendInBackground("welcome", () => ({ to: landlord.email, toName: landlord.name, subject: "Welcome to RentaFlow", html, text }));
}

module.exports = { sendSecretaryInvite, sendTenantInvite, sendPaymentReceipt, sendLandlordWelcome, sendInBackground };
