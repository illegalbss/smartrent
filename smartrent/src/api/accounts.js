import { api, fetchFile } from "./client";

const qs = (params) =>
  new URLSearchParams(Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== "")).toString();

// General account, property account (?propertyId) and stores (?unitType=COMMERCIAL);
// every figure comes from the same server-side ledgers, so they reconcile.
export const accountsApi = {
  get: (params) => api.get(`/accounts?${qs(params)}`),
  // type: general | property | stores | owing | paid | partial
  reportFile: (params) => fetchFile(`/accounts/report?${qs(params)}`),
};
