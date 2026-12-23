import type {
  AppSettings,
  IntegrationsView,
  OrderItem,
  PricingPlan,
  ProductItem,
  PublishResult,
  RoundingMode,
  SampleImage,
  ScanRecord,
  ScanSummary,
  StoreOrder,
  StoreProfile,
  UserProfile,
  WalletStatus,
} from "./types";

export class ApiError extends Error {
  status: number;
  payload: Record<string, unknown> | null;

  constructor(message: string, status: number, payload: Record<string, unknown> | null = null) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

async function req<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...options,
  });
  if (!res.ok) {
    let msg = res.statusText;
    let payload: Record<string, unknown> | null = null;
    try {
      const data = await res.json();
      if (data && typeof data.detail === "object" && data.detail !== null) {
        payload = data.detail as Record<string, unknown>;
        msg = String(payload.message || payload.code || res.statusText);
      } else {
        payload = data;
        msg = String(data.detail || JSON.stringify(data));
      }
    } catch {
      const text = await res.text().catch(() => "");
      if (text) msg = text;
    }
    throw new ApiError(msg || `HTTP ${res.status}`, res.status, payload);
  }
  return res.json() as Promise<T>;
}

export const CURRENCY_SYMBOL: Record<string, string> = {
  ILS: "₪",
  USD: "$",
  EUR: "€",
  THB: "฿",
};

export function formatMoney(val: number | null | undefined, currency: string): string {
  if (val === null || val === undefined || val <= 0) return "—";
  const sym = CURRENCY_SYMBOL[currency] ?? currency;
  const formatted = Number.isInteger(val) ? String(val) : val.toFixed(2);
  return `${sym}${formatted}`;
}

export function getActiveProductImage(product: ProductItem): string {
  if (product.selected_image_mode === "web" && product.web_image_url) {
    return product.web_image_url;
  }
  if (product.selected_image_mode === "crop") {
    return product.crop_url;
  }
  return product.studio_crop_url;
}

export const api = {
  // --- Auth (Google Sign-In + Gmail OTP) ---
  getAuthConfig: () =>
    req<{ google_client_id: string; google_oauth_enabled: boolean; smtp_configured: boolean }>(
      "/api/auth/config"
    ),
  getMe: () =>
    req<{ authenticated: boolean; user: UserProfile | null; smtp_configured: boolean }>(
      "/api/auth/me"
    ),
  googleLogin: (credential: string, lang: string = "en") =>
    req<{ authenticated: boolean; user: UserProfile; token: string }>("/api/auth/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential, lang }),
    }),
  requestOtp: (email: string, lang: string = "en") =>
    req<{
      sent: boolean;
      email: string;
      delivery: "smtp" | "dev_local";
      dev_code?: string;
      message: string;
    }>("/api/auth/request-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, lang }),
    }),
  verifyOtp: (email: string, code: string, lang: string = "en") =>
    req<{ authenticated: boolean; user: UserProfile; token: string }>("/api/auth/verify-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code, lang }),
    }),
  logout: () => req<{ logged_out: boolean }>("/api/auth/logout", { method: "POST" }),

  // --- Samples & Settings ---
  getSamples: () => req<{ samples: SampleImage[] }>("/api/samples"),
  getSettings: () => req<AppSettings>("/api/settings"),
  updateSettings: (payload: Partial<AppSettings>) =>
    req<AppSettings>("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  // --- Per-Platform API Integrations & Auto-Publish ---
  getIntegrations: () => req<IntegrationsView>("/api/integrations"),
  updateIntegrations: (payload: Record<string, unknown>) =>
    req<IntegrationsView>("/api/integrations", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  testIntegration: (platform: string) =>
    req<{ ok: boolean; message: string }>(`/api/integrations/test/${platform}`, {
      method: "POST",
    }),
  publishScan: (
    scanId: string,
    platform: "shopify" | "woocommerce" | "shopee" | "tiktok" | "webhook",
    productIds?: string[]
  ) =>
    req<{ result: PublishResult; scan: ScanRecord; credits_balance: number }>(
      `/api/scans/${scanId}/publish/${platform}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product_ids: productIds ?? null }),
      }
    ),

  // --- Billing, Credits & Pay-Per-Upload ---
  getPublicPlans: () =>
    req<{ plans: PricingPlan[]; starter_free_credits: number }>("/api/billing/plans"),
  getWallet: () => req<WalletStatus>("/api/billing/status"),
  checkoutPlan: (planId: string) =>
    req<{
      mode: "live_redirect" | "sandbox_instant";
      checkout_url?: string;
      credits_added?: number;
      credits_balance?: number;
      message?: string;
    }>("/api/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan_id: planId }),
    }),

  downloadExport: async (
    scanId: string,
    fmt: "shopify" | "woocommerce" | "shopee" | "ebay" | "amazon" | "excel"
  ) => {
    const res = await fetch(`/api/scans/${scanId}/export/${fmt}`, {
      credentials: "include",
    });
    if (!res.ok) {
      let msg = res.statusText;
      let payload: Record<string, unknown> | null = null;
      try {
        const data = await res.json();
        if (data && typeof data.detail === "object" && data.detail !== null) {
          payload = data.detail as Record<string, unknown>;
          msg = String(payload.message || res.statusText);
        } else {
          msg = String(data.detail || res.statusText);
        }
      } catch {
        // ignore
      }
      throw new ApiError(msg, res.status, payload);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${scanId}_${fmt}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // --- User-Isolated Scans & Products ---
  listScans: () => req<{ scans: ScanSummary[] }>("/api/scans"),
  getScan: (scanId: string) => req<ScanRecord>(`/api/scans/${scanId}`),
  deleteScan: (scanId: string) =>
    req<{ deleted: boolean; files_removed?: number }>(`/api/scans/${scanId}`, { method: "DELETE" }),
  deleteScanSourceImage: (scanId: string) =>
    req<ScanRecord>(`/api/scans/${scanId}/source-image`, { method: "DELETE" }),

  uploadShelf: (file: File, autoEnrich = true, lang = "en") => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("auto_enrich", String(autoEnrich));
    fd.append("lang", lang);
    return req<ScanRecord>("/api/scans/upload", {
      method: "POST",
      body: fd,
    });
  },

  scanSample: (sampleId: string, autoEnrich = true, lang = "en") =>
    req<ScanRecord>("/api/scans/sample", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sample_id: sampleId, auto_enrich: autoEnrich, lang }),
    }),

  updateScanPricing: (
    scanId: string,
    payload: {
      shelf_currency?: string;
      sell_currency?: string;
      exchange_rate?: number;
      markup_percent?: number;
      rounding_mode?: RoundingMode;
      store_name?: string;
    }
  ) =>
    req<ScanRecord>(`/api/scans/${scanId}/pricing`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  enrichAll: (scanId: string, limit = 30, lang = "en") =>
    req<ScanRecord>(`/api/scans/${scanId}/enrich-all?limit=${limit}&lang=${encodeURIComponent(lang)}`, {
      method: "POST",
    }),

  priceScanByMarket: (scanId: string, offsetPercent = -5, roundingMode?: RoundingMode) =>
    req<ScanRecord>(`/api/scans/${scanId}/price-by-market`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offset_percent: offsetPercent, rounding_mode: roundingMode }),
    }),

  priceMasterByMarket: (offsetPercent = -5, roundingMode?: RoundingMode) =>
    req<ScanRecord>("/api/catalog/price-by-market", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offset_percent: offsetPercent, rounding_mode: roundingMode }),
    }),

  updateProduct: (productId: string, payload: Partial<ProductItem>) =>
    req<ProductItem>(`/api/products/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  deleteProduct: (productId: string) =>
    req<{ deleted: boolean }>(`/api/products/${productId}`, {
      method: "DELETE",
    }),

  enrichProduct: (productId: string, query?: string, lang = "en") =>
    req<ProductItem>(`/api/products/${productId}/enrich`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: query || null, lang }),
    }),

  uploadProductPhotos: (productId: string, files: FileList | File[]) => {
    const fd = new FormData();
    Array.from(files).slice(0, 6).forEach((f) => fd.append("files", f));
    return req<ProductItem>(`/api/products/${productId}/photos`, {
      method: "POST",
      body: fd,
    });
  },

  generateStudioPackshot: (productId: string) =>
    req<ProductItem>(`/api/products/${productId}/studio-packshot`, {
      method: "POST",
    }),

  exportUrl: (scanId: string, fmt: "shopify" | "woocommerce" | "excel") =>
    `/api/scans/${scanId}/export/${fmt}`,

  // --- Public Read-Only Shareable Links ---
  getPublicStore: (scanId: string) => req<ScanRecord>(`/api/public/store/${scanId}`),
  getPublicProduct: (productId: string) =>
    req<{ product: ProductItem; scan: ScanRecord }>(`/api/public/product/${productId}`),

  // --- Unified Master Catalog (All Scans Combined) ---
  getMasterCatalog: () => req<ScanRecord>("/api/catalog"),
  updateMasterPricing: (payload: {
    shelf_currency?: string;
    sell_currency?: string;
    exchange_rate?: number;
    markup_percent?: number;
    rounding_mode?: RoundingMode;
    store_name?: string;
  }) =>
    req<ScanRecord>("/api/catalog/pricing", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  publishMasterCatalog: (platform: "shopify" | "woocommerce" | "shopee" | "tiktok" | "webhook") =>
    req<{ result: PublishResult; catalog: ScanRecord; credits_balance: number }>(
      `/api/catalog/publish/${platform}`,
      { method: "POST" }
    ),
  downloadMasterExport: async (
    fmt: "shopify" | "woocommerce" | "shopee" | "ebay" | "amazon" | "excel"
  ) => {
    const res = await fetch(`/api/catalog/export/${fmt}`, { credentials: "include" });
    if (!res.ok) {
      let msg = res.statusText;
      let payload: Record<string, unknown> | null = null;
      try {
        const data = await res.json();
        if (data && typeof data.detail === "object" && data.detail !== null) {
          payload = data.detail as Record<string, unknown>;
          msg = String(payload.message || res.statusText);
        } else {
          msg = String(data.detail || res.statusText);
        }
      } catch {
        // ignore
      }
      throw new ApiError(msg, res.status, payload);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shelfdrop_master_${fmt}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // --- 1-Click OAuth (Google, Shopify, Shopee, TikTok) ---
  getOAuthStatus: () =>
    req<{
      google: { enabled: boolean };
      shopify: { enabled: boolean; callback_url: string };
      shopee: { enabled: boolean; callback_url: string };
      tiktok: { enabled: boolean; callback_url: string };
    }>("/api/oauth/status"),
  getShopifyOAuthConfig: () => req<{ enabled: boolean }>("/api/oauth/shopify/config"),
  startShopifyOAuth: (shopDomain: string) =>
    req<{ authorize_url: string; shop: string; state: string }>("/api/oauth/shopify/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shop_domain: shopDomain }),
    }),
  startShopeeOAuth: (region = "TH") =>
    req<{ authorize_url: string; state: string; region: string }>(
      `/api/oauth/shopee/start?region=${encodeURIComponent(region)}`,
      { method: "POST" }
    ),
  startTikTokOAuth: (region = "US") =>
    req<{ authorize_url: string; state: string; region: string }>(
      `/api/oauth/tiktok/start?region=${encodeURIComponent(region)}`,
      { method: "POST" }
    ),

  // --- Instant Unified Storefront (/s/:slug) & Seller Orders ---
  getMyStore: () =>
    req<{
      profile: StoreProfile;
      published_product_count: number;
      orders_count: number;
      new_orders_count: number;
    }>("/api/my-store"),
  updateMyStore: (payload: Partial<StoreProfile>) =>
    req<{ profile: StoreProfile }>("/api/my-store", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  listOrders: () => req<{ orders: StoreOrder[] }>("/api/orders"),
  updateOrderStatus: (orderId: string, status: StoreOrder["status"]) =>
    req<{ order: StoreOrder }>(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }),
  getPublicInstantStore: (slug: string) =>
    req<{ profile: StoreProfile; products: ProductItem[]; product_count: number }>(
      `/api/public/s/${slug}`
    ),
  placePublicOrder: (
    slug: string,
    payload: {
      buyer_name: string;
      buyer_contact: string;
      buyer_address: string;
      payment_method: string;
      note: string;
      items: OrderItem[];
    }
  ) =>
    req<{
      ok: boolean;
      order: StoreOrder;
      stripe_payment_link: string;
      promptpay_id: string;
    }>(`/api/public/s/${slug}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};
