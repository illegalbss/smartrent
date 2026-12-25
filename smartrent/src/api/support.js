import { api } from "./client";

// Help & Support chat with RentaFlow.
export const supportApi = {
  list: () => api.get("/support/threads"),
  create: (topic, message) => api.post("/support/threads", { topic, message }),
  get: (id) => api.get(`/support/threads/${id}`),
  reply: (id, message) => api.post(`/support/threads/${id}/messages`, { message }),

  adminUnread: () => api.get("/superadmin/support/unread"),
  adminList: (status = "") => api.get(`/superadmin/support/threads${status ? `?status=${status}` : ""}`),
  adminGet: (id) => api.get(`/superadmin/support/threads/${id}`),
  adminReply: (id, message) => api.post(`/superadmin/support/threads/${id}/messages`, { message }),
  adminSetStatus: (id, status) => api.post(`/superadmin/support/threads/${id}/status`, { status }),
};
