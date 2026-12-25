// Thin wrapper around Paystack's REST API. Every call is made with the
// LANDLORD's own secret key (each landlord connects their own Paystack
// account, so rent settles straight to them) — pass it as `secretKey`.
const PAYSTACK_BASE = "https://api.paystack.co";

async function paystackRequest(method, path, body, { secretKey } = {}) {
  if (!secretKey) return { ok: false, status: 409, error: "Paystack isn't connected for this account." };
  let res;
  try {
    res = await fetch(`${PAYSTACK_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, status: 502, error: "Could not reach Paystack. Please try again." };
  }

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.status) {
    return { ok: false, status: res.status || 502, error: json?.message || "Paystack request failed.", json };
  }
  return { ok: true, status: res.status, data: json.data, json };
}

module.exports = { paystackRequest, PAYSTACK_BASE };
