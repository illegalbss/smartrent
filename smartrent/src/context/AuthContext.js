import { createContext, useContext, useEffect, useState } from "react";
import { api, getToken, setToken, tokenClaims } from "../api/client";

function decodeRole(token) {
  try {
    return JSON.parse(atob(token.split(".")[1])).role;
  } catch {
    return null;
  }
}

function normalize(profile, role) {
  return { ...profile, role, fullName: profile.name };
}

const PROFILE_PATH = {
  landlord: "/landlord/profile",
  secretary: "/secretary/profile",
  tenant: "/tenant/profile",
  superadmin: "/superadmin/profile",
};
const LOGIN_PATH = {
  landlord: "/auth/landlord/login",
  secretary: "/auth/secretary/login",
  tenant: "/auth/tenant/login",
  superadmin: "/auth/superadmin/login",
};
const CHANGE_PASSWORD_PATH = {
  landlord: "/auth/landlord/change-password",
  secretary: "/auth/secretary/change-password",
  tenant: "/auth/tenant/change-password",
};
const ACCEPT_INVITE_PATH = { secretary: "/auth/secretary/accept-invite", tenant: "/auth/tenant/accept-invite" };

// Logged out automatically after an hour with no use, so a phone or computer
// left alone doesn't stay signed in. The last-use time is kept in this
// browser so it also counts while the app is closed.
const IDLE_LIMIT_MS = 60 * 60 * 1000;
const LAST_ACTIVE_KEY = "rf_last_active";
const NOTICE_KEY = "rf_logout_notice";
const IDLE_NOTICE = "You were logged out because RentaFlow wasn't used for an hour. Please log in again.";

function readLastActive() {
  try {
    return Number(localStorage.getItem(LAST_ACTIVE_KEY) || 0);
  } catch {
    return 0;
  }
}
function writeLastActive(t = Date.now()) {
  try {
    localStorage.setItem(LAST_ACTIVE_KEY, String(t));
  } catch {}
}
const idleTooLong = () => {
  const last = readLastActive();
  if (last > 0 && Date.now() - last > IDLE_LIMIT_MS) return true;
  // The server's one-hour login has run out (e.g. the app was closed).
  const exp = tokenClaims()?.exp;
  return Boolean(exp) && Date.now() >= exp * 1000;
};
// While in use, swap the login for a fresh one-hour token every 10 minutes.
const REFRESH_AFTER_MS = 10 * 60 * 1000;

// The login pages show this once, after an automatic logout.
export function takeLogoutNotice() {
  try {
    const msg = sessionStorage.getItem(NOTICE_KEY);
    sessionStorage.removeItem(NOTICE_KEY);
    return msg || "";
  } catch {
    return "";
  }
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    async function restoreSession() {
      const token = getToken();
      if (!token) {
        setReady(true);
        return;
      }
      if (idleTooLong()) {
        setToken(null);
        try {
          sessionStorage.setItem(NOTICE_KEY, IDLE_NOTICE);
        } catch {}
        setReady(true);
        return;
      }
      writeLastActive();
      const role = decodeRole(token);
      const path = PROFILE_PATH[role];
      if (!path) {
        setToken(null);
        setReady(true);
        return;
      }
      try {
        const { data } = await api.get(path);
        setUser(normalize(data, role));
      } catch {
        setToken(null);
      }
      setReady(true);
    }
    restoreSession();
  }, []);

  // While logged in: note each tap or key press (at most every 30 seconds),
  // and log out once an hour has passed with none — checked every minute and
  // whenever the app is opened again.
  useEffect(() => {
    if (!user) return undefined;
    writeLastActive();
    let lastWrite = Date.now();
    let refreshing = false;
    const onActivity = () => {
      // Back after an hour away: this first tap logs out, it doesn't count as use.
      if (idleTooLong()) return check();
      const now = Date.now();
      if (now - lastWrite > 30000) {
        lastWrite = now;
        writeLastActive(lastWrite);
      }
      const iat = tokenClaims()?.iat;
      if (iat && now - iat * 1000 > REFRESH_AFTER_MS && !refreshing) {
        refreshing = true;
        api
          .post("/auth/session/refresh", {})
          .then((r) => {
            if (getToken() && r.data?.token) setToken(r.data.token);
          })
          .catch(() => {})
          .finally(() => {
            refreshing = false;
          });
      }
    };
    const check = () => {
      if (!idleTooLong()) return;
      try {
        sessionStorage.setItem(NOTICE_KEY, IDLE_NOTICE);
      } catch {}
      setToken(null);
      setUser(null);
    };
    const onVisible = () => document.visibilityState === "visible" && check();
    const events = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(check, 60000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity, { capture: true }));
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [user]);

  async function login(email, password, role) {
    try {
      const { data } = await api.post(LOGIN_PATH[role], { email, password });
      writeLastActive();
      setToken(data.token);
      const profile = normalize(data[role], role);
      setUser(profile);
      return { ok: true, user: profile };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async function registerLandlord({ fullName, email, phone, password, accountType }) {
    try {
      const { data } = await api.post("/auth/landlord/signup", { name: fullName, email, phone, password, accountType });
      setToken(data.token);
      const profile = normalize(data.landlord, "landlord");
      setUser(profile);
      return { ok: true, user: profile };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async function acceptInvite(role, { token: inviteToken, password }) {
    try {
      const { data } = await api.post(ACCEPT_INVITE_PATH[role], { token: inviteToken, password });
      setToken(data.token);
      const profile = normalize(data[role], role);
      setUser(profile);
      return { ok: true, user: profile };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  function logout() {
    setToken(null);
    setUser(null);
  }

  async function updateProfile(updates) {
    try {
      const body =
        user.role === "landlord"
          ? { name: updates.fullName, phone: updates.phone }
          : { phone: updates.phone, ...(user.role === "tenant" && updates.email && { email: updates.email }) };
      const { data } = await api.put(PROFILE_PATH[user.role], body);
      setUser(normalize(data, user.role));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async function changePassword(currentPassword, newPassword) {
    try {
      await api.post(CHANGE_PASSWORD_PATH[user.role], { currentPassword, newPassword });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  // Ends every other login of this account; this device gets a fresh token.
  async function logoutEverywhere() {
    try {
      const { data } = await api.post("/auth/logout-all");
      setToken(data.token);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  const isStaff = user?.role === "landlord" || user?.role === "secretary";
  const isSuperAdmin = user?.role === "superadmin";

  return (
    <AuthContext.Provider
      value={{
        user,
        ready,
        isStaff,
        isSuperAdmin,
        login,
        registerLandlord,
        acceptInvite,
        logout,
        updateProfile,
        changePassword,
        logoutEverywhere,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
