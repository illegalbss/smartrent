// Three ways to send email, checked in this order:
//  1. Brevo's web API — BREVO_API_KEY (an "xkeysib-…" API key) and MAIL_FROM.
//     Works everywhere, including Cloudflare Workers (which can't use SMTP).
//  2. Any SMTP service (Brevo: smtp-relay.brevo.com) — SMTP_HOST, SMTP_USER,
//     SMTP_PASS, and MAIL_FROM (a sender verified in Brevo).
//  3. A Gmail account with a Google App Password — GMAIL_USER, GMAIL_APP_PASSWORD.
// SMTP/Gmail are created lazily so the server still boots when email isn't
// configured; nodemailer is only loaded when SMTP is actually used.
let transporter = null;

function smtpConfig() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    const port = Number(SMTP_PORT) || 587;
    return { host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } };
  }
  if (GMAIL_USER && GMAIL_APP_PASSWORD) {
    return { service: "gmail", auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD.replace(/\s+/g, "") } };
  }
  return null;
}

function fromAddress() {
  return process.env.MAIL_FROM || process.env.GMAIL_USER || process.env.SMTP_USER;
}

const useBrevoApi = () => Boolean(process.env.BREVO_API_KEY);

function getTransporter() {
  // Workers can't open SMTP connections; there only the web API is used.
  if (process.env.RUNTIME === "cloudflare") return null;
  const config = smtpConfig();
  if (!config) return null;
  if (!transporter) {
    const nodemailer = require("nodemailer");
    transporter = nodemailer.createTransport(config);
  }
  return transporter;
}

function isMailerConfigured() {
  return useBrevoApi() || Boolean(getTransporter());
}

async function sendViaBrevoApi({ to, subject, text, html }) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "RentaFlow", email: fromAddress() },
      to: [{ email: to }],
      subject,
      ...(html && { htmlContent: html }),
      ...(text && { textContent: text }),
    }),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(`Email could not be sent (Brevo ${res.status}${detail?.message ? `: ${detail.message}` : ""}).`);
  }
}

async function sendMail({ to, subject, text, html }) {
  if (useBrevoApi()) return sendViaBrevoApi({ to, subject, text, html });
  const t = getTransporter();
  if (!t) throw new Error("Email is not configured. Set BREVO_API_KEY, or the SMTP_* (Brevo) or GMAIL_* settings.");
  await t.sendMail({ from: `"RentaFlow" <${fromAddress()}>`, to, subject, text, html });
}

module.exports = { sendMail, isMailerConfigured };
