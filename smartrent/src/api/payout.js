import { api } from "./client";

// The landlord's Online Payments setup: add-on status and their own Paystack account.
export const payoutApi = {
  status: () => api.get("/landlord/payout"),
  connectPaystack: (publicKey, secretKey) => api.post("/landlord/payout/paystack", { publicKey, secretKey }),
  disconnectPaystack: () => api.delete("/landlord/payout/paystack"),
  // The landlord's own bank account shown to tenants (send accountNumber "" to remove).
  saveBank: (data) => api.put("/landlord/payout/bank", data),
};
