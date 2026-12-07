// Workers shim for nodemailer (cloudflare branch only). Workers can't open
// SMTP connections, so email goes through Brevo's web API (services/mailer.js)
// and nodemailer is never used there — this keeps it out of the Worker.
module.exports = {
  createTransport() {
    throw new Error("SMTP isn't available on Cloudflare Workers. Set BREVO_API_KEY to send email through Brevo's web API.");
  },
};
