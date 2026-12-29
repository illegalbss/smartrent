// Reusable email helper: Brevo's transactional email HTTP API.
// (HTTP, not SMTP — SMTP connections are unreliable on Vercel serverless.)
//
// Environment variables (values live in the Vercel project, never in code):
//   BREVO_API_KEY    — Brevo API key (Brevo > SMTP & API > API Keys)
//   MAIL_FROM_EMAIL  — a sender address verified in Brevo
//   MAIL_FROM_NAME   — optional, defaults to "RentaFlow"
//
// Usage: await sendEmail({ to, toName, subject, html, text })
// Throws on failure, so callers decide whether to surface or swallow errors.

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

function isEmailConfigured() {
  return Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM_EMAIL);
}

// Which settings are missing (names only — never the values), for server logs.
function missingEmailSettings() {
  return ["BREVO_API_KEY", "MAIL_FROM_EMAIL"].filter((k) => !process.env[k]);
}

async function sendEmail({ to, toName, subject, html, text, timeoutMs = 8000 }) {
  if (!isEmailConfigured()) {
    throw new Error(`Email is not configured: missing ${missingEmailSettings().join(", ")}.`);
  }
  if (!to || !subject || (!html && !text)) throw new Error("sendEmail needs to, subject and html or text.");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(BREVO_URL, {
      method: "POST",
      headers: {
        "api-key": process.env.BREVO_API_KEY,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { email: process.env.MAIL_FROM_EMAIL, name: process.env.MAIL_FROM_NAME || "RentaFlow" },
        to: [toName ? { email: to, name: toName } : { email: to }],
        subject,
        ...(html ? { htmlContent: html } : {}),
        ...(text ? { textContent: text } : {}),
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      // Brevo's error body says what is wrong (e.g. unverified sender); it never contains the key.
      const body = await res.text().catch(() => "");
      throw new Error(`Brevo email failed (${res.status}): ${body.slice(0, 300)}`);
    }
    return res.json().catch(() => ({}));
  } catch (err) {
    if (err.name === "AbortError") throw new Error(`Brevo email timed out after ${timeoutMs} ms.`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Escape text placed inside an HTML email.
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

module.exports = { sendEmail, isEmailConfigured, missingEmailSettings, escapeHtml };
