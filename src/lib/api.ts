// API client — talk ke bakeshop-be Go backend.
// Unified auth (Bu Santi 21 Jul 2026): pakai SATU token key `bakeshop-token`
// (same as POS). Login flow: user login di POS `/`, JWT stored, ecom reads
// same key. Role di JWT determine access.
// Client-side fetch pakai ABSOLUTE root "/api/v1" — dilayani nginx POS
// yang forward ke backend:7889.

import { bacaBersama, tulisCookie } from "@/lib/alamat";

const API_PREFIX = "/api/v1";
const TOKEN_KEY = "bakeshop-token";

// Sejak 2 Des 2026 token di cookie bersama `.tbksanti.id` (lihat
// lib/alamat.ts), supaya satu login berlaku di domain utama dan semua alamat
// cabang. Nama cookie SAMA dengan POS. Token lama di localStorage dipindah
// sekali, jadi customer yang sedang login tidak ter-logout oleh perubahan ini.
const COOKIE_TOKEN = "tbk_token";

export function getToken(): string | null {
  return typeof window === "undefined" ? null : bacaBersama(COOKIE_TOKEN, TOKEN_KEY, true);
}
export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  tulisCookie(COOKIE_TOKEN, token);
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* abaikan */ }
}

// Backward-compat aliases — komponen lama masih pakai setAdminToken etc.
// Semua sekarang tulis ke same TOKEN_KEY.
export const getAdminToken = getToken;
export const setAdminToken = setToken;
export const getCustomerToken = getToken;
export const setCustomerToken = setToken;

// Decode JWT payload (unsafe — cuma untuk read claims di FE, tidak validate).
export function decodeToken(): { role?: string; email?: string; fullname?: string; id?: string } | null {
  const tk = getToken();
  if (!tk) return null;
  try {
    const parts = tk.split(".");
    if (parts.length !== 3) return null;
    return JSON.parse(atob(parts[1]));
  } catch {
    return null;
  }
}

type Scope = "admin" | "customer" | "public";

/**
 * @param scope WAJIB disebut untuk endpoint ber-auth. Bawaannya "public"
 * = tanpa token, dan lupa menyebutnya TIDAK bikin gagal kompilasi — cuma
 * 401 saat dipakai. Sepuluh method panel rumah pernah kena ini sekaligus
 * (24 Okt 2026): endpointnya benar, tokennya tidak pernah ikut terkirim.
 * Semua path `/ecom/admin/*` memakai "admin"; `/ecom/orders`, `/ecom/cart`,
 * dan alamat customer memakai "customer".
 */
export async function request<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
  scope: Scope = "public"
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = scope !== "public" ? getToken() : null;
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_PREFIX}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data?.message || data?.error || res.statusText;
    throw new Error(typeof msg === "string" ? msg : "Request failed");
  }
  return (data?.body ?? data) as T;
}

export const adminApi = {
  login: (email: string, password: string) =>
    request<{ access_token: string; user: { id: string; role: string; fullname: string } }>(
      "POST",
      "/ecom/admin/auth/login",
      { email, password, device_fingerprint: "" },
      "public"
    ),

  logout: () => {
    setAdminToken(null);
    return Promise.resolve();
  },

  listProducts: (params?: { search?: string; cursor?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.cursor) q.set("cursor", params.cursor);
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return request<{ items: EcomAdminProduct[]; next_cursor: string }>(
      "GET",
      `/ecom/admin/products${qs ? "?" + qs : ""}`,
      undefined,
      "admin"
    );
  },

  // ─── Katalog produk toko rumah (21 Okt 2026) ───────────────────────────
  // Panel ini punya katalognya sendiri: produk yang dibuat di sini tidak
  // pernah terlihat di POS, dan produk Bekasi tidak pernah terlihat di sini.
  // Backend menolak id produk Bekasi dengan "tidak ditemukan".
  createProduct: (data: Record<string, unknown>) =>
    request<EcomAdminProduct>("POST", "/ecom/admin/products", data, "admin"),

  updateProduct: (id: string, data: Record<string, unknown>) =>
    request<EcomAdminProduct>("PUT", `/ecom/admin/products/${id}`, data, "admin"),

  deleteProduct: (id: string) =>
    request<null>("DELETE", `/ecom/admin/products/${id}`, undefined, "admin"),

  /**
   * Satu-satunya jalur ubah stok. Wajib alasan dan menulis jejak ke
   * Pergerakan Stok — sengaja dipisah dari updateProduct supaya tidak ada
   * form yang bisa menimpa stok diam-diam.
   */
  adjustStock: (id: string, data: { new_stock: number; reason: string; note?: string }) =>
    request<unknown>("POST", `/ecom/admin/products/${id}/adjust-stock`, data, "admin"),

  // ─── Harga grosir (kartonan) produk rumah ──────────────────────────────
  // Backend memaksa target 'all_customers': toko rumah tidak punya konsep
  // member POS, dan storefront memang hanya membaca tier itu.
  listTiers: (productId: string) =>
    request<EcomPriceTier[]>("GET", `/ecom/admin/products/${productId}/tiers`, undefined, "admin"),

  createTier: (productId: string, data: TierPayload) =>
    request<EcomPriceTier>("POST", `/ecom/admin/products/${productId}/tiers`, data, "admin"),

  updateTier: (productId: string, tierId: string, data: TierPayload) =>
    request<EcomPriceTier>("PUT", `/ecom/admin/products/${productId}/tiers/${tierId}`, data, "admin"),

  deleteTier: (productId: string, tierId: string) =>
    request<null>("DELETE", `/ecom/admin/products/${productId}/tiers/${tierId}`, undefined, "admin"),

  /** Kategori + pemasok POS — dipakai bersama kedua tempat. */
  catalogRefs: () =>
    request<{ categories: { id: string; name: string }[]; suppliers: { id: string; name: string }[] }>(
      "GET", "/ecom/admin/catalog-refs", undefined, "admin"),

  listStockMovements: (params?: { type?: string; page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.type) q.set("type", params.type);
    if (params?.page) q.set("page", String(params.page));
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return request<EcomStockMovement[]>("GET", `/ecom/admin/stock-movements${qs ? `?${qs}` : ""}`, undefined, "admin");
  },

  getProduct: (id: string) =>
    request<EcomAdminProduct>("GET", `/ecom/admin/products/${id}`, undefined, "admin"),

  updateEcomFields: (id: string, data: EcomFieldsPayload) =>
    request<EcomAdminProduct>("PATCH", `/ecom/admin/products/${id}/ecom-fields`, data, "admin"),

  // Ecom categories CRUD (terpisah dari POS categories).
  listCategories: () =>
    request<EcomCategoryAdmin[]>("GET", "/ecom/admin/categories", undefined, "admin"),
  createCategory: (data: EcomCategoryPayload) =>
    request<EcomCategoryAdmin>("POST", "/ecom/admin/categories", data, "admin"),
  updateCategory: (id: string, data: EcomCategoryPayload) =>
    request<EcomCategoryAdmin>("PUT", `/ecom/admin/categories/${id}`, data, "admin"),
  deleteCategory: (id: string) =>
    request<null>("DELETE", `/ecom/admin/categories/${id}`, undefined, "admin"),

  // Ecom orders admin (Sprint 1).
  listOrders: (params?: { status?: string; search?: string; cursor?: string; limit?: number; location?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.search) q.set("search", params.search);
    if (params?.cursor) q.set("cursor", params.cursor);
    if (params?.limit) q.set("limit", String(params.limit));
    // Kosong = Gabungan (dua toko). Lihat pemilih tempat di AdminPesananList.
    if (params?.location) q.set("location", params.location);
    const qs = q.toString();
    return request<EcomAdminOrderListResponse>("GET", `/ecom/admin/orders${qs ? "?" + qs : ""}`, undefined, "admin");
  },
  getOrder: (id: string) =>
    request<CustomerOrderDetail>("GET", `/ecom/admin/orders/${id}`, undefined, "admin"),
  updateOrderStatus: (id: string, status: string) =>
    request<CustomerOrderDetail>("PATCH", `/ecom/admin/orders/${id}/status`, { status }, "admin"),
  setOrderShipping: (id: string, data: { awb: string; courier?: string; service?: string }) =>
    request<CustomerOrderDetail>("POST", `/ecom/admin/orders/${id}/shipping`, data, "admin"),
  createBiteshipShipment: (id: string) =>
    request<CustomerOrderDetail>("POST", `/ecom/admin/orders/${id}/biteship-create`, undefined, "admin"),
  // Sync status Biteship manual — fallback kalau webhook missed.
  /** URL PDF label resmi Biteship (6 Des 2026). 422 = paket Biteship belum mendukung. */
  biteshipLabel: (id: string) =>
    request<{ file_url: string }>("GET", `/ecom/admin/orders/${id}/biteship-label`, undefined, "admin"),
  syncBiteshipStatus: (id: string) =>
    request<CustomerOrderDetail>("POST", `/ecom/admin/orders/${id}/biteship-sync`, undefined, "admin"),
  // Balance Biteship — untuk dashboard widget.
  getBiteshipBalance: () =>
    request<{ balance: number; currency: string }>("GET", "/ecom/admin/biteship/balance", undefined, "admin"),

  // Sprint 1 #4 (30 Jul 2026) — Komplain customer admin panel.
  listComplaints: (status?: string, location?: string) =>
    request<ComplaintAdmin[]>(
      "GET",
      (() => {
        const q = new URLSearchParams();
        if (status && status !== "all") q.set("status", status);
        if (location) q.set("location", location);
        const qs = q.toString();
        return `/ecom/admin/complaints${qs ? "?" + qs : ""}`;
      })(),
      undefined,
      "admin",
    ),
  replyComplaint: (id: string, data: { reply: string; status: "in_review" | "resolved" | "rejected" }) =>
    request<ComplaintAdmin>("PATCH", `/ecom/admin/complaints/${id}`, data, "admin"),

  // Sprint 3 #14 — Review moderation
  listReviewsAdmin: (params?: { hidden_only?: boolean; product_id?: string }) => {
    const q = new URLSearchParams();
    if (params?.hidden_only) q.set("hidden_only", "1");
    if (params?.product_id) q.set("product_id", params.product_id);
    const qs = q.toString();
    return request<ReviewAdmin[]>(
      "GET",
      `/ecom/admin/reviews${qs ? "?" + qs : ""}`,
      undefined,
      "admin",
    );
  },
  toggleReviewHide: (id: string, hidden: boolean) =>
    request<null>("PATCH", `/ecom/admin/reviews/${id}`, { is_hidden: hidden }, "admin"),

  // Sprint 3 #13 — Admin Dashboard stats + low stock
  getDashboardStats: () =>
    request<EcomAdminDashboardStats>("GET", "/ecom/admin/dashboard", undefined, "admin"),
  getLowStock: (limit = 10) =>
    request<EcomLowStockItem[]>("GET", `/ecom/admin/low-stock?limit=${limit}`, undefined, "admin"),

  // Sprint 3 #16 — Admin dispatch restock notif
  dispatchRestockNotif: (productID: string) =>
    request<null>("POST", `/ecom/admin/products/${productID}/dispatch-restock`, {}, "admin"),

  // Sprint 4 Chunk 1 (30 Jul 2026) — Customer management.
  listCustomers: (params: { search?: string; page?: number; limit?: number; location?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.search) q.set("search", params.search);
    if (params.page) q.set("page", String(params.page));
    if (params.limit) q.set("limit", String(params.limit));
    if (params.location) q.set("location", params.location);
    const suffix = q.toString() ? `?${q}` : "";
    return request<EcomAdminCustomerListResponse>("GET", `/ecom/admin/customers${suffix}`, undefined, "admin");
  },
  getCustomer: (id: string) =>
    request<EcomAdminCustomerDetail>("GET", `/ecom/admin/customers/${id}`, undefined, "admin"),
  setCustomerActive: (id: string, isActive: boolean) =>
    request<null>("PATCH", `/ecom/admin/customers/${id}/active`, { is_active: isActive }, "admin"),

  // Sprint 4 Chunk 2 (31 Jul 2026) — Refund flow.
  createRefund: (data: EcomRefundCreatePayload) =>
    request<EcomRefundResponse>("POST", "/ecom/admin/refunds", data, "admin"),
  listRefundsByOrder: (orderID: string) =>
    request<EcomRefundResponse[]>("GET", `/ecom/admin/orders/${orderID}/refunds`, undefined, "admin"),

  // Sprint 4 Chunk 5 (31 Jul 2026) — Ecom settings.
  /** `location` kosong = baris toko rumah (perilaku sebelum pengaturan
   *  dipecah per tempat). Tiap toko punya nama, logo, warna, nomor WA, dan
   *  ALAMAT JEMPUT sendiri. */
  getSettings: (location?: string) => // `location` diabaikan backend: toko ditentukan alamat/akun
    request<EcomSettings>("GET",
      `/ecom/admin/settings${location ? `?location=${location}` : ""}`, undefined, "admin"),
  updateSettings: (patch: Partial<EcomSettings>, location?: string) =>
    request<EcomSettings>("PATCH",
      `/ecom/admin/settings${location ? `?location=${location}` : ""}`, patch, "admin"),

  // Sprint 5 Chunk 6 (2 Aug 2026) — Broadcast push.
  /** `semua_cabang` (superadmin saja) = semua customer toko online. Tanpa
   *  itu hanya customer yang pernah memesan di toko cabang panel ini. */
  sendBroadcast: (data: { title: string; body: string; url?: string; semua_cabang?: boolean }) =>
    request<EcomBroadcastResponse>("POST", "/ecom/admin/broadcasts", data, "admin"),
  listBroadcasts: () =>
    request<EcomBroadcastResponse[]>("GET", "/ecom/admin/broadcasts", undefined, "admin"),

  // Sprint 5 Chunk 8 (2 Aug 2026) — Analytics deep.
  getAnalytics: (location?: string) =>
    request<EcomAdminAnalytics>("GET",
      `/ecom/admin/analytics${location ? `?location=${location}` : ""}`, undefined, "admin"),

  // Sprint 5 Chunk 9 (2 Aug 2026) — Activity log.
  // Sprint 5 Chunk 10 (2 Aug 2026) — Bulk product ops.
  bulkProductOps: (
    action: "publish" | "unpublish" | "sync_price" | "reset_price",
    productIDs: string[],
  ) =>
    request<{ affected_count: number; skipped_count: number }>(
      "POST", "/ecom/admin/products/bulk",
      { action, product_ids: productIDs }, "admin"
    ),

  listActivity: (params: { action?: string; admin_id?: string; search?: string; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.action && params.action !== "all") q.set("action", params.action);
    if (params.admin_id) q.set("admin_id", params.admin_id);
    if (params.search) q.set("search", params.search);
    if (params.limit) q.set("limit", String(params.limit));
    const suffix = q.toString() ? `?${q}` : "";
    return request<EcomActivityLogRow[]>("GET", `/ecom/admin/activity${suffix}`, undefined, "admin");
  },

  // Sprint 5 — Voucher CRUD.
  listVouchers: () => request<VoucherAdmin[]>("GET", "/ecom/admin/vouchers", undefined, "admin"),
  createVoucher: (data: VoucherPayload) =>
    request<VoucherAdmin>("POST", "/ecom/admin/vouchers", data, "admin"),
  updateVoucher: (id: string, data: VoucherPayload) =>
    request<VoucherAdmin>("PUT", `/ecom/admin/vouchers/${id}`, data, "admin"),
  deleteVoucher: (id: string) =>
    request<null>("DELETE", `/ecom/admin/vouchers/${id}`, undefined, "admin"),

  // Upload gambar produk ecom. Multipart form-data (bypass generic request()
  // yang JSON-only). Endpoint /upload berlaku umum, dipakai POS + ecom.
  uploadImage: async (
    file: File,
    type: "products" | "payment-proof" | "store-logo" = "products",
  ): Promise<{ url: string; filename: string }> => {
    const tk = getToken();
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${API_PREFIX}/upload?type=${type}`, {
      method: "POST",
      headers: tk ? { Authorization: `Bearer ${tk}` } : {},
      body: fd,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.message || "Gagal upload gambar");
    }
    return data?.body ?? data;
  },
};

// ─── Customer self-service (Sprint 2) ─────────────────────────────
export const accountApi = {
  getMe: () =>
    request<{ id: string; email: string; fullname: string; phone: string; role: string }>(
      "GET", "/auth/session", undefined, "customer"
    ),
  updateProfile: (data: { fullname?: string; phone?: string }) =>
    request<unknown>("PATCH", "/auth/me", data, "customer"),
  changePassword: (data: { current_password: string; new_password: string }) =>
    request<unknown>("POST", "/auth/me/password", data, "customer"),

  // Password reset via email OTP (public endpoints).
  requestResetOTP: (email: string) =>
    request<unknown>("POST", "/auth/password-reset/request", { email }, "public"),
  confirmResetOTP: (data: { email: string; otp: string; new_password: string }) =>
    request<unknown>("POST", "/auth/password-reset/confirm", data, "public"),

  // Reviews — customer submit/update review.
  checkReviewEligibility: (productId: string) =>
    request<{ can_review: boolean; my_review?: ReviewItem }>(
      "GET", `/ecom/products/${productId}/reviews/me`, undefined, "customer"
    ),
  submitReview: (data: { product_id: string; rating: number; comment?: string }) =>
    request<unknown>("POST", "/ecom/reviews", data, "customer"),
};

/**
 * Harga grosir satu tingkat. `price` disimpan PER SATUAN — admin mengetik
 * total paket ("beli 3 = Rp 149.000"), layarnya yang membagi saat menyimpan.
 */
export interface EcomPriceTier {
  id: string;
  min_qty: number;
  price: number;
  target_type: string;
  note?: string;
  starts_at?: string | null;
  expires_at?: string | null;
}

export interface TierPayload {
  min_qty: number;
  price: number;
  target_type: "all_customers";
  note?: string;
  /** "YYYY-MM-DD". String kosong = hapus batasnya. Backend membaca
   *  `expires_at` sebagai AKHIR hari itu, jadi "sampai 31 Des" mencakup
   *  31 Desember penuh. */
  starts_at?: string;
  expires_at?: string;
}

export interface EcomStockMovement {
  id: string;
  product_id: string;
  product?: { name_id?: string; name?: string; sku?: string; unit?: string };
  type: "in" | "out";
  quantity: number;
  reason?: string;
  note?: string;
  created_at: string;
}

export interface EcomAdminProduct {
  id: string;
  /** Produk khusus online (tidak ada di kasir, dikelola penuh di panel).
   *  false = produk kasir Bekasi: di panel hanya tampilan online-nya. */
  online_only?: boolean;
  name: string;
  name_id: string;
  sku: string;
  /**
   * Sisa dari masa katalog masih digabung. Sejak migration 000075 katalog
   * rumah terpisah, jadi untuk produk di panel ini `stock_pos` dan
   * `stock_ecom` menunjuk angka yang sama. Pakai `stock_ecom`.
   */
  stock_pos: number;
  selling_price: number;
  member_price?: number | null;
  image?: string;
  stock_ecom: number;
  ecom_price: number | null;
  ecom_member_price: number | null;
  ecom_is_available: boolean;
  ecom_description: string | null;
  ecom_image: string | null;
  ecom_images?: string[];
  ecom_category_id: string | null;
  ecom_category_name?: string;
  ecom_weight_grams: number | null;
  ecom_min_order: number;
}

export interface EcomFieldsPayload {
  /** Stok toko + online digabung 29 Sep 2026 — BE menolak patch stok dari
   *  endpoint ini. Field dihapus dari payload; ubah stok lewat POS. */
  ecom_price?: number | null;
  ecom_member_price?: number | null;
  ecom_is_available?: boolean;
  ecom_description?: string | null;
  ecom_image?: string | null;
  ecom_images?: string[];
  ecom_category_id?: string | null;
  ecom_weight_grams?: number | null;
  ecom_min_order?: number;
}

export interface EcomCategoryAdmin {
  id: string;
  name: string;
  name_id?: string;
  icon_name?: string;
  sort_order: number;
  is_active: boolean;
  product_count: number;
}

// ─── Ecom Admin Orders (Sprint 1) ────────────────────────────────
export interface EcomAdminOrderListItem {
  id: string;
  total: number;
  shipping_cost: number;
  ecom_status: string;
  item_count: number;
  recipient: string;
  courier?: string;
  awb?: string;
  created_at: string;
  payment_method?: string;
  /** Toko asal pesanan — menentukan paketnya dijemput di mana. */
  location: "home" | "store";
  /** Cabang pemilik toko (26 Des 2026: toko online per cabang). Kunci toko yang sebenarnya; `location` sisa lama. */
  branch_id?: string;
  branch_slug?: string;
  store_name?: string;
  /** Terisi kalau pesanan ini satu pembayaran dengan pesanan lain. */
  checkout_group_id?: string;
}

export interface EcomAdminOrderListResponse {
  items: EcomAdminOrderListItem[];
  next_cursor?: string;
  counts_by_status: Record<string, number>;
}

// Sprint 5 — Voucher.
export interface VoucherAdmin {
  id: string;
  code: string;
  /** Toko pemilik voucher. Potongannya HANYA mengenai pesanan toko ini. */
  location: "home" | "store";
  description?: string;
  type: "percent" | "fixed";
  value: number;
  min_subtotal: number;
  max_discount?: number;
  usage_limit: number;
  used_count: number;
  starts_at?: string;
  expires_at?: string;
  is_active: boolean;
  created_at?: string;
}

export interface VoucherPayload {
  code: string;
  location: "home" | "store";
  description?: string;
  type: "percent" | "fixed";
  value: number;
  min_subtotal?: number;
  max_discount?: number | null;
  usage_limit?: number;
  starts_at?: string;
  expires_at?: string;
  is_active?: boolean;
}

// Sprint 5b — Reviews.
export interface ReviewItem {
  id: string;
  rating: number;
  comment?: string;
  user_name: string;
  created_at: string;
}
export interface ReviewSummary {
  count: number;
  average: number;
  distribution: Record<string, number>;
}

export interface VoucherValidateResponse {
  code: string;
  description?: string;
  type: "percent" | "fixed";
  value: number;
  discount: number;
}

export interface EcomCategoryPayload {
  name: string;
  name_id?: string;
  icon_name?: string;
  sort_order?: number;
  is_active?: boolean;
}

// ─── Public storefront API (Fase 2) ─────────────────────────────────
export interface EcomCategory {
  id: string;
  name: string;
  name_id: string;
  icon_name?: string;
  sort_order?: number;
  is_active?: boolean;
  product_count: number;
}

export interface EcomProductListItem {
  id: string;
  name: string;
  name_id: string;
  sku: string;
  category_id: string;
  category_name?: string;
  image?: string;
  price: number;
  member_price?: number;
  stock: number;
  weight_grams?: number;
  min_order: number;
  is_low_stock: boolean;
  /** Toko yang menjual barang ini. Storefront melayani dua toko sejak
   *  30 Okt 2026, dan jarak kirimnya menentukan ongkir. */
  location: "home" | "store";
  /** Cabang pemilik toko (26 Des 2026: toko online per cabang). Kunci toko yang sebenarnya; `location` sisa lama. */
  branch_id?: string;
  branch_slug?: string;
  store_name?: string;
}

export interface EcomProductDetail extends EcomProductListItem {
  description?: string;
  images?: string[]; // gallery URLs untuk swipe
  tiers?: { min_qty: number; price: number; note?: string }[];
}

export interface EcomProductListResponse {
  items: EcomProductListItem[];
  /** Penanda halaman berikutnya (posisi). Kosong = sudah semua. */
  next_cursor: string;
  /** Jumlah seluruh produk yang cocok, bukan yang sudah dimuat. */
  total?: number;
}

export const publicApi = {
  /** `location` kosong = hitung lintas toko (beranda); diisi = satu toko. */
  listCategories: (cabang?: string) =>
    request<EcomCategory[]>("GET", `/ecom/categories${cabang ? `?cabang=${encodeURIComponent(cabang)}` : ""}`),
  listProducts: (params?: {
    category?: string;
    search?: string;
    sort?: "price_asc" | "price_desc" | "name" | "";
    cursor?: string;
    limit?: number;
    // Sprint 2 #7 — filter harga
    min_price?: number;
    max_price?: number;
    /** Kosong = semua toko. Diisi (slug/id cabang) = halaman toko. Di
     *  alamat cabang backend memaksa toko alamat itu. */
    cabang?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.category) q.set("category", params.category);
    if (params?.search) q.set("search", params.search);
    if (params?.sort) q.set("sort", params.sort);
    if (params?.cursor) q.set("cursor", params.cursor);
    if (params?.limit) q.set("limit", String(params.limit));
    if (params?.min_price && params.min_price > 0) q.set("min_price", String(params.min_price));
    if (params?.max_price && params.max_price > 0) q.set("max_price", String(params.max_price));
    if (params?.cabang) q.set("cabang", params.cabang);
    const qs = q.toString();
    return request<EcomProductListResponse>("GET", `/ecom/products${qs ? "?" + qs : ""}`);
  },
  getProduct: (id: string) => request<EcomProductDetail>("GET", `/ecom/products/${id}`),
  // Sprint 2 #6 — Related products cross-sell
  getRelated: (id: string, limit = 6) =>
    request<EcomProductListItem[]>("GET", `/ecom/products/${id}/related?limit=${limit}`),
  // Sprint 3 #16 — Restock alert
  restockStatus: (id: string) =>
    request<{ subscribed: boolean }>("GET", `/ecom/products/${id}/restock-alert`, undefined, "customer"),
  restockSubscribe: (id: string) =>
    request<null>("POST", `/ecom/products/${id}/restock-alert`, {}, "customer"),
  restockUnsubscribe: (id: string) =>
    request<null>("DELETE", `/ecom/products/${id}/restock-alert`, undefined, "customer"),
  listReviews: (productId: string, limit = 20) =>
    request<{ items: ReviewItem[]; summary: ReviewSummary }>(
      "GET", `/ecom/products/${productId}/reviews?limit=${limit}`
    ),
};

export function formatRp(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return "Rp " + n.toLocaleString("id-ID");
}

// formatETD — normalize response ETD Biteship ke bahasa Indonesia.
// Contoh input yang di-cover:
//   "1 - 2 days" → "1-2 hari"
//   "1 days" (grammar salah dari Biteship) → "1 hari" / "Besok sampai"
//   "1 day" → "Besok sampai"
//   "2-3 hari" (dari stub kita) → "2-3 hari" (pass-through)
//   "" atau null → "Estimasi menyusul"
// Angka "1 hari" khusus di-idiomatis ke "Besok sampai" — pattern
// Tokopedia/Shopee — lebih natural dari "1 hari".
export function formatETD(etd: string | undefined | null): string {
  if (!etd) return "Estimasi menyusul";
  let s = etd.trim();
  // Normalize whitespace + strip "days"/"day" → "hari".
  s = s.replace(/\s+/g, " ").replace(/\s*-\s*/g, "-");
  s = s.replace(/\bdays?\b/gi, "hari").replace(/\bhour(s)?\b/gi, "jam");
  // "1 hari" / "1hari" → "Besok sampai" (idiomatic).
  if (/^1\s*hari$/i.test(s)) return "Besok sampai tujuan";
  // Kalau tinggal angka aja (kadang Biteship return "2"), asumsi hari.
  if (/^\d+$/.test(s)) return `${s} hari`;
  return s;
}

// ─── Customer Cart API (Fase 3) ─────────────────────────────────────
export interface CartItem {
  id: string;
  product_id: string;
  name: string;
  name_id: string;
  sku: string;
  image?: string;
  quantity: number;
  price: number;
  member_price?: number;
  stock: number;
  min_order: number;
  weight_grams?: number;
  subtotal: number;
  /** Toko asal barang — menentukan paket mana dia ikut dan ongkirnya. */
  location: "home" | "store";
  /** Cabang pemilik toko (26 Des 2026: toko online per cabang). Kunci toko yang sebenarnya; `location` sisa lama. */
  branch_id?: string;
  branch_slug?: string;
  store_name: string;
  unavailable?: boolean;
  unavailable_reason?: string;
}

/** Isi keranjang dari satu toko. Tiap toko dikirim terpisah dengan ongkirnya
 *  sendiri, jadi checkout menghasilkan satu pesanan per kelompok. */
export interface CartGroup {
  location: "home" | "store";
  /** Cabang pemilik toko (26 Des 2026: toko online per cabang). Kunci toko yang sebenarnya; `location` sisa lama. */
  branch_id?: string;
  branch_slug?: string;
  store_name: string;
  items: CartItem[];
  subtotal: number;
  total_qty: number;
  min_order_amount: number;
}

export interface Cart {
  items: CartItem[];
  groups: CartGroup[];
  item_count: number;
  total_qty: number;
  subtotal: number;
  total_weight_grams: number;
  has_unavailable: boolean;
}

export const cartApi = {
  get: () => request<Cart>("GET", "/ecom/cart", undefined, "customer"),
  add: (productId: string, quantity: number) =>
    request<Cart>("POST", "/ecom/cart/items", { product_id: productId, quantity }, "customer"),
  update: (itemId: string, quantity: number) =>
    request<Cart>("PATCH", `/ecom/cart/items/${itemId}`, { quantity }, "customer"),
  remove: (itemId: string) =>
    request<Cart>("DELETE", `/ecom/cart/items/${itemId}`, undefined, "customer"),
};

// ─── Address Book API (Fase 3b) ─────────────────────────────────────
export interface Address {
  id: string;
  label: string;
  recipient_name: string;
  recipient_phone: string;
  province: string;
  city: string;
  district: string;
  subdistrict: string;
  zipcode: string;
  // Biteship area_id dari Maps API — unlock coverage kurir yang butuh presisi
  // (Anteraja, Ninja, ID Express). Null untuk alamat lama.
  biteship_area_id?: string;
  street_address: string;
  notes?: string;
  is_default: boolean;
  /** Koordinat dari GPS. Dipakai kurir instan (Gojek/Grab) yang menghitung
   *  tarif dari titik, bukan dari area_id. Kolomnya sudah ada di tabel
   *  `ecom_addresses` sejak awal, tapi FE belum pernah mengirimnya. */
  latitude?: number;
  longitude?: number;
}

export interface AddressPayload {
  label: string;
  recipient_name: string;
  recipient_phone: string;
  province: string;
  city: string;
  district: string;
  subdistrict: string;
  zipcode: string;
  biteship_area_id?: string;
  street_address: string;
  notes?: string;
  is_default: boolean;
  /** Koordinat — diisi dari GPS atau hasil pencarian otomatis saat disimpan.
   *  TIDAK PERNAH ditampilkan ke customer: mereka tidak perlu tahu soal
   *  lintang-bujur, yang mereka pedulikan adalah pilihan kurirnya muncul.
   *  Tanpa ini Gojek/Grab/Lalamove tidak bisa menghitung jarak. */
  latitude?: number;
  longitude?: number;
}

// Biteship Area — response dari GET /ecom/shipping/areas?q=...
export interface BiteshipArea {
  id: string;
  name: string;                              // "Pesanggrahan, Jakarta Selatan, DKI Jakarta. 12250"
  country_code: string;
  postal_code: number;
  administrative_division_level_1_name: string; // Province
  administrative_division_level_2_name: string; // City
  administrative_division_level_3_name: string; // District
}

export const addressApi = {
  list: () => request<Address[]>("GET", "/ecom/addresses", undefined, "customer"),
  create: (data: AddressPayload) => request<Address>("POST", "/ecom/addresses", data, "customer"),
  update: (id: string, data: AddressPayload) => request<Address>("PUT", `/ecom/addresses/${id}`, data, "customer"),
  remove: (id: string) => request<null>("DELETE", `/ecom/addresses/${id}`, undefined, "customer"),
};

// Public — no auth. Dipakai address form autocomplete + kalau nanti register
// flow tambah alamat.
export const shippingApi = {
  searchAreas: (q: string) =>
    request<BiteshipArea[]>("GET", `/ecom/shipping/areas?q=${encodeURIComponent(q)}`),
};

// ─── Checkout API (Fase 3c-3d) ──────────────────────────────────────
export interface ShippingRate {
  courier: string;
  courier_name: string;
  service: string;
  service_name: string;
  cost: number;
  etd: string;
}

/** Ongkir untuk SATU toko. Tiap toko dikirim dari alamat berbeda, jadi
 *  tarifnya dihitung sendiri dan customer memilih kurir per toko. */
export interface ShippingRateGroup {
  location: "home" | "store";
  /** Cabang pemilik toko (26 Des 2026: toko online per cabang). Kunci toko yang sebenarnya; `location` sisa lama. */
  branch_id?: string;
  branch_slug?: string;
  store_name: string;
  total_weight_grams: number;
  subtotal: number;
  rates: ShippingRate[];
  /** Diisi kalau toko INI gagal dihitung ongkirnya. Toko lain tetap bisa. */
  error?: string;
}

export interface ShippingRatesResponse {
  address: {
    label: string;
    recipient_name: string;
    city: string;
    province: string;
  };
  total_weight_grams: number;
  groups: ShippingRateGroup[];
}

export interface CheckoutOrderSummary {
  order_id: string;
  location: "home" | "store";
  /** Cabang pemilik toko (26 Des 2026: toko online per cabang). Kunci toko yang sebenarnya; `location` sisa lama. */
  branch_id?: string;
  branch_slug?: string;
  store_name: string;
  subtotal: number;
  shipping_cost: number;
  voucher_code?: string;
  voucher_discount?: number;
  total: number;
}

export interface CheckoutResponse {
  /** Pengikat semua pesanan dari satu kali checkout — satu pembayaran. */
  checkout_group_id: string;
  orders: CheckoutOrderSummary[];
  /** Pesanan pertama; dipakai sebagai tujuan pengalihan setelah checkout. */
  order_id: string;
  grand_total: number;
  subtotal: number;
  shipping_cost: number;
  total: number;
  voucher_discount?: number;
  // URL halaman Midtrans yang customer buka untuk membayar
  // — VA number/QR code/e-wallet redirect page ditentukan channel.
  payment_url?: string;
  payment_channel?: string;
  payment_mode: "pg" | "manual";
  ecom_status: string;
}

export const checkoutApi = {
  getShippingRates: (addressId: string, opts?: { selected_item_ids?: string[]; buy_now_items?: { product_id: string; quantity: number }[] }) =>
    request<ShippingRatesResponse>("POST", "/ecom/shipping/rates", {
      address_id: addressId,
      selected_item_ids: opts?.selected_item_ids,
      buy_now_items: opts?.buy_now_items,
    }, "customer"),
  createOrder: (data: {
    /** Wajib kalau ada toko yang dikirim. Kosong kalau semuanya diambil di toko. */
    address_id?: string;
    /** Satu entri per toko yang ada barangnya di keranjang. */
    groups: {
      location: "home" | "store";
      /** Cabang pemilik toko (26 Des 2026: toko online per cabang). Kunci toko yang sebenarnya; `location` sisa lama. */
      branch_id?: string;
      branch_slug?: string;
      /** "pickup" = ambil di toko: tanpa kurir, ongkir 0. */
      fulfillment?: "delivery" | "pickup";
      // CODE Biteship (mis. "sicepat"/"reg") — dipakai BE untuk Create Order API.
      // Kosong untuk pickup.
      shipping_courier: string;
      shipping_service: string;
      // Display name (mis. "SiCepat"/"Reguler") — untuk render di UI
      shipping_courier_name?: string;
      shipping_service_name?: string;
      shipping_cost: number;
      shipping_etd: string;
      /** Voucher TOKO INI. Voucher toko lain ditolak backend. */
      voucher_code?: string;
    }[];
    notes?: string;
    selected_item_ids?: string[];
    buy_now_items?: { product_id: string; quantity: number }[];
  }) => request<CheckoutResponse>("POST", "/ecom/checkout/create-order", data, "customer"),
  /** `location` menentukan toko mana yang diperiksa: minimum belanjanya
   *  dihitung dari subtotal toko itu saja. */
  validateVoucher: (code: string, branchId: string, selectedItemIds?: string[]) =>
    request<VoucherValidateResponse>("POST", "/ecom/checkout/validate-voucher",
      { code, branch_id: branchId, selected_item_ids: selectedItemIds }, "customer"),
};

// ─── Customer Orders API (Fase 3e) ──────────────────────────────────
export interface CustomerOrderListItem {
  id: string;
  total: number;
  ecom_status: string;
  item_count: number;
  first_item: string;
  created_at: string;
  payment_paid_at?: string;
  /** Terisi kalau pesanan ini satu pembayaran dengan pesanan lain. */
  checkout_group_id?: string;
  store_name?: string;
}

export interface PickupInfo {
  store_name: string;
  area?: string;
  address?: string;
  phone?: string;
  opening_hours?: string;
  latitude?: number;
  longitude?: number;
  /** Waktu admin menandai "Siap diambil". */
  ready_at?: string;
  /** Pemesan — dicocokkan kasir saat orangnya datang. */
  customer_name?: string;
  customer_phone?: string;
}

/** Cabang publik (GET /branches/public). Dipakai checkout untuk ambil di toko. */
export interface BranchPublic {
  id: string;
  slug: string;
  name: string;
  area: string;
  type: "offline" | "online" | "hybrid";
  /** `store` / `home` — mencocokkan blok toko di keranjang. */
  location?: string;
  address?: string;
  phone?: string;
  latitude?: number;
  longitude?: number;
  opening_hours?: string;
  pickup_enabled: boolean;
  shop_url: string;
}

export const branchApi = {
  listPublic: () => request<BranchPublic[]>("GET", "/branches/public", undefined, "public"),
};

export interface CustomerOrderDetail {
  /** Toko pesanan: "home" (rumah) atau "store" (Bekasi). */
  location?: "home" | "store";
  /** Cabang pemilik toko (26 Des 2026: toko online per cabang). Kunci toko yang sebenarnya; `location` sisa lama. */
  branch_id?: string;
  branch_slug?: string;
  id: string;
  subtotal: number;
  shipping_cost: number;
  total: number;
  ecom_status: string;
  // Waktu kurir tandai sampai. Isi kalau status = delivered / completed
  // (kalau completed = customer sudah konfirmasi, atau auto-complete 7d).
  ecom_delivered_at?: string;
  created_at: string;
  /** URL bukti transfer yang sudah di-upload customer. Kosong = belum. */
  payment_proof?: string;
  /** Nama orang toko yang menandai lunas (admin/kasir). Kosong = otomatis
   *  dari Midtrans, atau belum lunas. Hanya ada di tampilan admin. */
  payment_confirmed_by?: string;
  /** Label resmi Biteship tersedia (admin saja; saklar BITESHIP_LABEL_API). */
  label_biteship?: boolean;
  /** Satu checkout bisa menghasilkan beberapa pesanan (keranjang dua toko)
   *  yang dibayar SEKALI. Terisi hanya kalau grupnya lebih dari satu. */
  checkout_group_id?: string;
  group_orders?: {
    order_id: string;
    store_name: string;
    total: number;
    status?: string;
    is_self: boolean;
  }[];
  /** Jumlah yang harus ditransfer — mencakup semua pesanan dalam grup. */
  group_total?: number;
  /** "delivery" (kurir) atau "pickup" (ambil di toko). */
  fulfillment?: "delivery" | "pickup";
  /** Terisi untuk pesanan pickup: toko tempat mengambil. */
  pickup?: PickupInfo;
  /** Rekening transfer milik toko pesanan ini (Tahap 3). */
  rekening_tujuan?: { bank_name: string; account_number: string; account_holder: string }[];
  kontak_wa?: string;
  items: {
    product_id: string;
    name: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
    image?: string;
  }[];
  shipping: {
    courier: string;
    service_name: string;
    etd: string;
    awb?: string;
    // Public tracking link Biteship — customer klik "Lacak Paket" tanpa copy
    // AWB ke web kurir manual. Include peta + history.
    tracking_url?: string;
    biteship_order_id?: string;
    address: {
      label: string;
      recipient_name: string;
      recipient_phone: string;
      street_address: string;
      subdistrict: string;
      district: string;
      city: string;
      province: string;
      zipcode: string;
      notes?: string;
    };
  };
  payment: {
    mode: "pg" | "manual";
    // Halaman Midtrans. Customer menekan "Bayar Sekarang" lalu dibuka payment_url
    // di new tab (VA number / QR code / e-wallet redirect page).
    payment_url?: string;
    channel?: string;                    // bca/qris/ovo/dst
    channel_category?: string;           // virtual-account/qris/e-wallet/credit-card
    reference?: string;
    paid_at?: string;
    expired_at?: string;
  };
}

export type ComplaintReason = "barang_rusak" | "barang_salah" | "barang_kurang" | "lainnya";

export interface Complaint {
  id: string;
  order_id: string;
  user_id: string;
  reason: ComplaintReason;
  reason_label: string;
  description: string;
  images: string[];
  status: "open" | "in_review" | "resolved" | "rejected";
  admin_reply?: string;
  created_at: string;
  resolved_at?: string;
}

// Admin view — tambah user_name yang di-join BE dari users table
export interface ComplaintAdmin extends Complaint {
  user_name: string;
}

// Sprint 3 #13 — Admin Dashboard Ecom widgets
export interface EcomAdminDashboardStats {
  today_revenue: number;
  today_orders: number;
  month_revenue: number;
  month_orders: number;
  status_counts: Record<string, number>;
  top_products_month: Array<{ product_id: string; name: string; qty_sold: number; revenue: number }>;
  total_customers: number;
  complaints_pending: number;
  low_stock_count: number;
}

// Sprint 4 Chunk 1 (30 Jul 2026) — Customer management types.
export interface EcomAdminCustomerListItem {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  is_active: boolean;
  order_count: number;
  total_spent: number;
  last_order_date: string | null;
  created_at: string;
}
export interface EcomAdminCustomerListResponse {
  items: EcomAdminCustomerListItem[];
  next_cursor: string;
  total: number;
}
export interface EcomAdminCustomerOrderRow {
  id: string;
  created_at: string;
  status: string;
  total: number;
  item_count: number;
}
export interface EcomAdminCustomerDetail extends EcomAdminCustomerListItem {
  recent_orders: EcomAdminCustomerOrderRow[];
  address_count: number;
  avg_order_value: number;
  completed_count: number;
  pending_count: number;
  cancelled_count: number;
}

// Sprint 4 Chunk 2 — Refund types.
export type RefundMethod = "transfer_bank" | "ewallet" | "cash" | "voucher" | "other";
export interface RefundRestockItem {
  product_id: string;
  qty: number;
}
export interface EcomRefundCreatePayload {
  order_id: string;
  complaint_id?: string;
  amount: number;
  method: RefundMethod;
  note?: string;
  restock_items?: RefundRestockItem[];
}
export interface EcomRefundResponse {
  id: string;
  order_id: string;
  complaint_id?: string;
  amount: number;
  method: RefundMethod;
  note?: string;
  restocked_items: RefundRestockItem[];
  refunded_by: string;
  refunded_by_name?: string;
  refunded_at: string;
}

// Sprint 4 Chunk 5 — Ecom settings type (singleton, id='default').
export interface EcomSettings {
  /** Tempat yang pengaturannya ini: "home" | "store". */
  location?: string;
  /** Cabang pemilik toko online ini (26 Des 2026: toko online per cabang). */
  branch_id?: string;
  branch_slug?: string;
  branch_name?: string;
  /** Midtrans tersedia untuk cabang ini. Sementara hanya cabang pertama;
   *  cabang lain menerima transfer manual. */
  pg_tersedia?: boolean;
  /** Toko ini tayang di storefront publik atau belum. Jangan dinyalakan
   *  sebelum alamat jemputnya terisi — ongkir dihitung dari titik asal, dan
   *  kalau kosong titik itu jatuh ke alamat toko satunya. */
  storefront_enabled?: boolean;
  id: string;
  min_order_amount: number;
  wa_contact_number: string;
  wa_pretext?: string;
  announcement_bar_enabled: boolean;
  announcement_bar_text?: string;
  announcement_bar_cta_label?: string;
  announcement_bar_cta_url?: string;
  store_name: string;
  /** URL logo toko. Kosong = pakai logo bawaan yang digambar di kode. */
  store_logo?: string | null;
  /** Nama palet warna merek. Kosong = merah muda bawaan. */
  brand_color?: string | null;
  store_email?: string;
  store_pickup_address?: string;
  store_pickup_phone?: string;
  /** Koordinat titik jemput. Wajib kalau mau kurir instan (Gojek/Grab) —
   *  mereka menghitung tarif dari jarak tempuh, bukan dari wilayah. */
  store_pickup_latitude?: number | null;
  store_pickup_longitude?: number | null;
  store_pickup_area_id?: string;
  payment_pg_enabled: boolean;
  payment_manual_enabled: boolean;
  notif_order_email_enabled: boolean;
  // Sprint 5 Chunk 7 — Homepage CMS
  hero_kicker?: string;
  hero_title?: string;
  hero_subtitle?: string;
  hero_cta_label?: string;
  hero_cta_url?: string;
  pinned_product_ids?: string[];
  featured_category_ids?: string[];
}

// Sprint 5 Chunk 6 — Broadcast push types.
export interface EcomBroadcastResponse {
  id: string;
  title: string;
  body: string;
  url?: string;
  delivered_count: number;
  failed_count: number;
  total_subscribers: number;
  sent_by: string;
  sent_by_name?: string;
  sent_at: string;
}

// Sprint 5 Chunk 8 — Analytics types.
export interface AnalyticsDailyBucket {
  date: string;
  revenue: number;
  orders: number;
}
export interface AnalyticsChannelSlice {
  method: string;
  count: number;
  amount: number;
}
export interface EcomAdminAnalytics {
  range_from: string;
  range_to: string;
  total_orders: number;
  completed_count: number;
  total_revenue: number;
  avg_order_value: number;
  conversion_rate: number;
  cancel_rate: number;
  daily_revenue: AnalyticsDailyBucket[];
  funnel: Record<string, number>;
  payment_channels: AnalyticsChannelSlice[];
  /** Hanya terisi untuk superadmin (owner). Omzet tanpa ongkir. */
  harga_jual?: number;
  modal?: number;
  gain?: number;
}

// Sprint 5 Chunk 9 — Activity log types.
export interface EcomActivityLogRow {
  id: string;
  admin_id: string;
  admin_name?: string;
  action: string;
  target?: string;
  description: string;
  meta?: string; // raw JSON string from BE
  created_at: string;
}

export interface EcomLowStockItem {
  id: string;
  name: string;
  sku: string;
  stock_ecom: number;
}

// Sprint 3 #14 — Review moderation
export interface ReviewAdmin {
  id: string;
  product_id: string;
  product_name: string;
  user_id: string;
  user_name: string;
  user_email: string;
  rating: number;
  comment?: string;
  is_hidden: boolean;
  created_at: string;
}

export const complaintApi = {
  submit: (data: {
    order_id: string;
    reason: ComplaintReason;
    description: string;
    images?: string[];
  }) => request<Complaint>("POST", "/ecom/complaints", data, "customer"),
  listMine: () => request<Complaint[]>("GET", "/ecom/complaints", undefined, "customer"),
};

// Riwayat perjalanan paket dari Biteship. `history` urut TERLAMA dulu, sama
// seperti yang Biteship kirim — halaman lacak yang membaliknya.
export interface OrderTrackingEvent {
  status: string;
  /** Kalimat berbahasa Indonesia. Catatan asli Biteship berbahasa Inggris. */
  label: string;
  note: string;
  updated_at: string;
}

export interface OrderTracking {
  waybill_id: string;
  courier: string;
  status: string;
  link: string;
  history: OrderTrackingEvent[];
}

export const ordersApi = {
  list: () => request<CustomerOrderListItem[]>("GET", "/ecom/orders", undefined, "customer"),
  /** Mengembalikan null kalau resi belum terbit — itu keadaan normal, bukan error. */
  getTracking: (id: string) =>
    request<OrderTracking | null>("GET", `/ecom/orders/${id}/tracking`, undefined, "customer"),
  getDetail: (id: string) => request<CustomerOrderDetail>("GET", `/ecom/orders/${id}`, undefined, "customer"),
  // Marketplace-style "Barang Diterima". Body kosong; ownership via JWT.
  confirmReceived: (id: string) =>
    request<CustomerOrderDetail>("POST", `/ecom/orders/${id}/confirm-received`, {}, "customer"),
  // Sprint 1: cancel pending payment + retry link bayar
  cancelPending: (id: string) =>
    request<CustomerOrderDetail>("POST", `/ecom/orders/${id}/cancel`, {}, "customer"),
  retryPayment: (id: string) =>
    request<CustomerOrderDetail>("POST", `/ecom/orders/${id}/retry-payment`, {}, "customer"),
  submitPaymentProof: (id: string, paymentProof: string) =>
    request<CustomerOrderDetail>("POST", `/ecom/orders/${id}/payment-proof`, { payment_proof: paymentProof }, "customer"),
};
