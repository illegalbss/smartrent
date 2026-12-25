// Encrypts small secrets (a landlord's Paystack secret key) before they are
// stored, with AES-256-GCM. The encryption key comes from PAYMENT_KEYS_SECRET,
// or — if that isn't set — is derived from JWT_SECRET. Changing whichever is
// in use makes stored keys unreadable: landlords would simply reconnect.
const crypto = require("crypto");

const VERSION = "v1";

function encryptionKey() {
  const base = process.env.PAYMENT_KEYS_SECRET || process.env.JWT_SECRET;
  if (!base) throw new Error("PAYMENT_KEYS_SECRET (or JWT_SECRET) must be set to store payment keys.");
  return Buffer.from(crypto.hkdfSync("sha256", Buffer.from(base, "utf8"), Buffer.from("rentaflow-payment-keys"), Buffer.from("v1"), 32));
}

function seal(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ct = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64"), tag.toString("base64"), ct.toString("base64")].join(":");
}

// Returns null if the value is missing, tampered with, or sealed with another key.
function open(sealed) {
  if (!sealed) return null;
  try {
    const [version, iv, tag, ct] = String(sealed).split(":");
    if (version !== VERSION) return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(ct, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

module.exports = { seal, open };
