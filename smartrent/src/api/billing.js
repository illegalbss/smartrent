import { api, uploadFile, downloadFile, fetchBlob } from "./client";

// Landlords paying RentaFlow (bank transfer), and the super admin side.
export const billingApi = {
  status: () => api.get("/billing/status"),
  // fields: item, period, months, amountPaid, paidOn, senderName, note; receipt optional.
  reportPayment: (fields, receipt) => uploadFile("/billing/payments", receipt || null, fields),

  adminSettings: () => api.get("/superadmin/billing/settings"),
  adminSaveSettings: (data) => api.put("/superadmin/billing/settings", data),
  adminStart: () => api.post("/superadmin/billing/start", {}),
  adminPayments: (query = "") => api.get(`/superadmin/billing/payments${query}`),
  adminConfirm: (id, note) => api.post(`/superadmin/billing/payments/${id}/confirm`, { note }),
  adminReject: (id, reason) => api.post(`/superadmin/billing/payments/${id}/reject`, { reason }),
  adminReceipt: (id) => fetchBlob(`/superadmin/billing/payments/${id}/receipt`),
  adminReport: (query, filename) => downloadFile(`/superadmin/billing/report${query}`, filename),
};
