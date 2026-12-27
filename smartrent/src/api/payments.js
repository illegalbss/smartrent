import { api, downloadFile, fetchFile } from "./client";

// A fresh id for each "Confirm and save", so a double tap or a retry can't
// record the same payment twice (the server returns the one already saved).
export function newClientRef() {
  return window.crypto?.randomUUID ? window.crypto.randomUUID() : `ref-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// Records a payment; if the same amount on the same day is already on record
// for this tenant, asks before saving it again.
async function createChecked(tenantId, data, clientRef) {
  const path = `/tenants/${tenantId}/payments`;
  try {
    return await api.post(path, { ...data, clientRef });
  } catch (err) {
    if (err.code !== "POSSIBLE_DUPLICATE") throw err;
    if (!window.confirm(`${err.message}\n\nIs this a different, second payment? Press OK to record it as well, or Cancel to stop.`)) {
      throw new Error("Not saved — this payment is already on record.");
    }
    return api.post(path, { ...data, clientRef, allowDuplicate: true });
  }
}

export const paymentsApi = {
  createChecked,
  listForTenant: (tenantId) => api.get(`/tenants/${tenantId}/payments`),
  create: (tenantId, data) => api.post(`/tenants/${tenantId}/payments`, data),
  update: (paymentId, data) => api.put(`/payments/${paymentId}`, data),
  remove: (paymentId) => api.delete(`/payments/${paymentId}`),
  auditLog: () => api.get("/payments/audit-log"),
  ledger: (month) => api.get(`/payments/ledger${month ? `?month=${month}` : ""}`),
  own: () => api.get("/tenant/payments"),
  paystackInitialize: (enableRecurring) => api.post("/tenant/payments/paystack/initialize", { enableRecurring }),
  paystackVerify: (reference) => api.post("/tenant/payments/paystack/verify", { reference }),
  downloadStatement: (tenantId, filename) => downloadFile(`/tenants/${tenantId}/payments/statement`, filename),
  downloadReceipt: (tenantId, paymentId, filename) => downloadFile(`/tenants/${tenantId}/payments/${paymentId}/receipt`, filename),
  downloadInvoice: (tenantId, filename) => downloadFile(`/tenants/${tenantId}/invoice`, filename),
  // For the preview window: the PDF plus the server's filename.
  statementFile: (tenantId) => fetchFile(`/tenants/${tenantId}/payments/statement`),
  receiptFile: (tenantId, paymentId) => fetchFile(`/tenants/${tenantId}/payments/${paymentId}/receipt`),
  invoiceFile: (tenantId) => fetchFile(`/tenants/${tenantId}/invoice`),
  tenantFile: (tenantId) => fetchFile(`/tenants/${tenantId}/tenant-file`),
  ownStatementFile: () => fetchFile("/tenant/payments/statement"),
  ownReceiptFile: (paymentId) => fetchFile(`/tenant/payments/${paymentId}/receipt`),
  financialReportFile: (tenantId, year, month) => fetchFile(`/tenants/${tenantId}/financial-report?year=${year}&month=${month}`),
};
