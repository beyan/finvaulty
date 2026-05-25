const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";
const TOKEN_KEY = "finvaulty_token";

const getToken = () => localStorage.getItem(TOKEN_KEY);

const request = async (path, options = {}) => {
  const query = options.params
    ? `?${new URLSearchParams(options.params).toString()}`
    : "";

  const token = getToken();

  const res = await fetch(`${API_BASE}${path}${query}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed with status ${res.status}`);
  }

  return res.status === 204 ? null : res.json();
};

// multipart upload — no Content-Type so browser sets boundary automatically
const upload = async (path, formData) => {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Upload failed with status ${res.status}`);
  }
  return res.json();
};

const apiClient = {
  // Dashboard
  getDashboardSummary: () => request("/dashboard/summary"),

  // Transactions
  getTransactionsSummary: (period) =>
    request("/transactions/summary", { ...(period ? { params: { period } } : {}) }),
  listTransactions: (type, period, page = 1, pageSize = 25) =>
    request("/transactions", { params: { type, ...(period ? { period } : {}), page, page_size: pageSize } }),
  createTransaction: (payload) =>
    request("/transactions/", { method: "POST", body: JSON.stringify(payload) }),
  deleteTransaction: (id) =>
    request(`/transactions/${id}`, { method: "DELETE" }),

  // Categories
  getCategories: () => request("/categories/"),
  createCategory: (payload) =>
    request("/categories/", { method: "POST", body: JSON.stringify(payload) }),
  updateCategoryBudget: (id, monthly_budget) =>
    request(`/categories/${id}/budget`, { method: "PATCH", body: JSON.stringify({ monthly_budget }) }),

  // Budget
  getBudgetVsActual: (period = "thisMonth") =>
    request("/transactions/budget-vs-actual", { params: { period } }),

  // Spend anomalies
  getSpendAnomalies: (threshold_pct = 50, min_abs = 500) =>
    request("/transactions/spend-anomalies", { params: { threshold_pct, min_abs } }),

  // Daily insights
  getDailyInsights: () => request("/dashboard/insights"),

  // Year in review
  getYearInReview: (year) => request("/dashboard/year-in-review", { params: { year } }),

  // Assets
  listAssets: (params = {}) => request("/assets/", { params }),
  listAssetClasses: () => request("/assets/classes"),
  getAsset: (id) => request(`/assets/${id}`),
  createAsset: (payload) =>
    request("/assets/", { method: "POST", body: JSON.stringify(payload) }),
  updateAsset: (id, payload) =>
    request(`/assets/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteAsset: (id) =>
    request(`/assets/${id}`, { method: "DELETE" }),
  refreshPrices: () =>
    request("/assets/prices/refresh", { method: "POST" }),
  getAssetsByClass: () => request("/assets/summary/by-class"),
  recalculateRecurring: () =>
    request("/assets/recurring/recalculate", { method: "POST" }),

  // Rebalancing
  getTargetAllocation: () => request("/assets/target-allocation"),
  setTargetAllocation: (allocations) =>
    request("/assets/target-allocation", { method: "PUT", body: JSON.stringify(allocations) }),
  getRebalanceSuggestions: () => request("/assets/rebalance"),

  // Goals
  listGoals: () => request("/goals/"),
  createGoal: (payload) =>
    request("/goals/", { method: "POST", body: JSON.stringify(payload) }),
  updateGoal: (id, payload) =>
    request(`/goals/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteGoal: (id) =>
    request(`/goals/${id}`, { method: "DELETE" }),
  setGoalAssets: (id, links) =>
    // links: [{ asset_id, allocation_pct }]
    request(`/goals/${id}/assets`, { method: "PUT", body: JSON.stringify({ links }) }),

  // Import (portfolio / assets)
  previewImport: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return upload("/import/preview", fd);
  },
  confirmImport: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return upload("/import/confirm", fd);
  },
  downloadTemplateUrl: () => `${API_BASE}/import/template`,

  // Import (bank statement → transactions)
  previewBankImport: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return upload("/import/transactions/preview", fd);
  },
  confirmBankImport: (bank, rows) =>
    request("/import/transactions/confirm", {
      method: "POST",
      body: JSON.stringify({ bank, rows }),
    }),
  downloadBankTemplateUrl: () => `${API_BASE}/import/bank-template`,

  // Kite integration
  getKiteStatus: () => request("/kite/status"),
  saveKiteConfig: (payload) =>
    request("/kite/config", { method: "POST", body: JSON.stringify(payload) }),
  getKiteLoginUrl: () => request("/kite/login-url"),
  createKiteSession: (request_token) =>
    request("/kite/session", { method: "POST", body: JSON.stringify({ request_token }) }),
  kiteSync: (include_mf = true) =>
    request(`/kite/sync?include_mf=${include_mf}`, { method: "POST" }),
  kiteSyncEquity: () => request("/kite/sync/equity", { method: "POST" }),
  kiteSyncMF: () => request("/kite/sync/mf", { method: "POST" }),
  kiteRefreshPrices: () => request("/kite/prices/refresh", { method: "POST" }),

  // Reports
  listReports: (limit = 50) => request("/reports/", { params: { limit } }),
  generateReport: (note) =>
    request("/reports/generate", { method: "POST", body: JSON.stringify({ note: note || null }) }),
  getTimeline: (limit = 24) => request("/reports/timeline", { params: { limit } }),
  getComparison: () => request("/reports/comparison"),
  getLatestReport: () => request("/reports/latest"),
  getReport: (id) => request(`/reports/${id}`),
  deleteReport: (id) => request(`/reports/${id}`, { method: "DELETE" }),
};

export default apiClient;
