const BASE_URL = process.env.REACT_APP_API_URL || "http://localhost:4000/api/v1";
const TOKEN_KEY = "smartrent_auth_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

// What the login token says about itself (role, iat/exp in seconds). Not a
// security check — the server verifies every token.
export function tokenClaims(token = getToken()) {
  try {
    return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return null;
  }
}

function authHeaders() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const NETWORK_ERROR_MESSAGE =
  "Can't reach the RentaFlow server. Check your internet connection, or turn off any ad-blocker/VPN for this site, then try again.";

// fetch() only rejects (with the browser's cryptic "Failed to fetch") when no
// response arrived at all — a dropped connection, blocker, or DNS hiccup.
// Reads are retried once after a short pause; writes are NOT, because the
// server may have saved it before the connection dropped (e.g. a payment
// recorded twice). Either way, surface a message people can act on.
async function fetchWithRetry(url, options) {
  try {
    return await fetch(url, options);
  } catch {
    if (options.method && options.method !== "GET") throw new Error(NETWORK_ERROR_MESSAGE);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    try {
      return await fetch(url, options);
    } catch {
      throw new Error(NETWORK_ERROR_MESSAGE);
    }
  }
}

async function request(path, { method = "GET", body } = {}) {
  const res = await fetchWithRetry(`${BASE_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.success === false) {
    // This login was ended (e.g. "Log out of all devices" on another phone,
    // or a password reset): drop it and go to the login page.
    // After an hour unused the login runs out (reason IDLE): the login page
    // then explains why (same notice key as AuthContext's idle logout).
    if (res.status === 401 && json?.code === "SESSION_ENDED" && getToken()) {
      const loginPage = tokenClaims()?.role === "superadmin" ? "/admin/login" : "/login";
      setToken(null);
      if (json.reason === "IDLE") {
        try {
          sessionStorage.setItem("rf_logout_notice", json.error);
        } catch {}
      }
      if (!window.location.pathname.startsWith(loginPage)) {
        window.location.assign(json.reason === "IDLE" ? loginPage : `${loginPage}?ended=1`);
      }
    }
    const message = json?.error || `Request failed (${res.status})`;
    const error = new Error(message);
    // Lets callers react to specific cases (e.g. POSSIBLE_DUPLICATE).
    error.code = json?.code;
    error.status = res.status;
    throw error;
  }
  return json;
}

export const api = {
  get: (path) => request(path, { method: "GET" }),
  post: (path, body) => request(path, { method: "POST", body }),
  put: (path, body) => request(path, { method: "PUT", body }),
  patch: (path, body) => request(path, { method: "PATCH", body }),
  delete: (path) => request(path, { method: "DELETE" }),
};

export async function fetchBlob(path) {
  const res = await fetch(`${BASE_URL}${path}`, { headers: authHeaders() });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error(json?.error || `Request failed (${res.status})`);
  }
  return res.blob();
}

// A file plus the name the server gave it (from Content-Disposition).
export async function fetchFile(path) {
  const res = await fetch(`${BASE_URL}${path}`, { headers: authHeaders() });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error(json?.error || `Request failed (${res.status})`);
  }
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  return { blob: await res.blob(), filename: match ? match[1] : null };
}

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename || "document.pdf";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function uploadFile(path, file, fields = {}) {
  const form = new FormData();
  if (file) form.append("file", file);
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));

  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.success === false) {
    throw new Error(json?.error || `Request failed (${res.status})`);
  }
  return json;
}

// Document downloads require the Authorization header, so a plain <a href>
// won't work — fetch the blob and trigger a browser save instead.
export async function downloadFile(path, filename) {
  const blob = await fetchBlob(path);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename || "document";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
