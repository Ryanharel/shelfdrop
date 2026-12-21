import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Package,
  Save,
  Store,
} from "lucide-react";
import { api, formatMoney } from "../api";
import { useI18n, type Lang } from "../i18n";
import type { StoreOrder, StoreProfile } from "../types";

const STORE_COPY: Record<
  Lang,
  {
    badge: string;
    subtitle: (count: number) => string;
    copyBtn: string;
    copiedBtn: string;
    openLiveBtn: string;
    formTitle: string;
    savedBanner: string;
    storeName: string;
    slugLabel: string;
    taglineLabel: string;
    whatsappLabel: string;
    lineLabel: string;
    promptpayLabel: string;
    currencyLabel: string;
    stripeLabel: string;
    saveBtn: string;
    ordersTitle: (n: number) => string;
    refreshBtn: string;
    noOrdersTitle: string;
    noOrdersDesc: string;
    addressPrefix: string;
    statusLabels: Record<StoreOrder["status"], string>;
  }
> = {
  en: {
    badge: "Built-In Instant Shop (No Shopify or Website Needed!)",
    subtitle: (n) => `All ${n} active products across all your shelf scans are live at one permanent link:`,
    copyBtn: "Copy Shop Link",
    copiedBtn: "Copied Link!",
    openLiveBtn: "Open Live Shop",
    formTitle: "Instant Shop Branding & Checkout Links",
    savedBanner: "Storefront settings saved! Your live shop link is updated.",
    storeName: "Store Name",
    slugLabel: "Permanent Store URL Slug (/s/your-slug)",
    taglineLabel: "Store Tagline",
    whatsappLabel: "WhatsApp Number",
    lineLabel: "LINE ID (Thailand)",
    promptpayLabel: "PromptPay ID / Phone (TH)",
    currencyLabel: "Currency",
    stripeLabel: "Stripe / PayPal Payment Link (Optional — US & Global)",
    saveBtn: "Save Instant Shop Settings",
    ordersTitle: (n) => `Incoming Customer Orders (${n})`,
    refreshBtn: "Refresh",
    noOrdersTitle: "No orders yet",
    noOrdersDesc:
      "Share your shop link in your TikTok, Instagram, LINE, or WhatsApp bio. When shoppers place an order from your cart, it appears right here instantly!",
    addressPrefix: "Address:",
    statusLabels: {
      new: "New",
      paid: "Paid",
      shipped: "Shipped",
      completed: "Completed",
      cancelled: "Cancelled",
    },
  },
  th: {
    badge: "หน้าร้านสำเร็จรูปในตัว (ไม่ต้องมี Shopify หรือทำเว็บเอง!)",
    subtitle: (n) => `สินค้าที่เปิดขายทั้งหมด ${n} รายการจากทุกชั้นวางออนไลน์พร้อมขายที่ลิงก์ถาวรนี้:`,
    copyBtn: "คัดลอกลิงก์ร้าน",
    copiedBtn: "คัดลอกแล้ว!",
    openLiveBtn: "เปิดดูหน้าร้านจริง",
    formTitle: "ตั้งชื่อร้านและช่องทางรับชำระเงิน",
    savedBanner: "บันทึกการตั้งค่าร้านเรียบร้อยแล้ว! ลิงก์ร้านของคุณอัปเดตทันที",
    storeName: "ชื่อร้านค้า",
    slugLabel: "ลิงก์ร้านถาวร (/s/ชื่อร้าน)",
    taglineLabel: "คำโปรยหน้าร้าน",
    whatsappLabel: "เบอร์ WhatsApp",
    lineLabel: "LINE ID (ไทย)",
    promptpayLabel: "พร้อมเพย์ / เบอร์โทร (PromptPay)",
    currencyLabel: "สกุลเงิน",
    stripeLabel: "ลิงก์รับบัตรเครดิต Stripe / PayPal (ไม่บังคับ)",
    saveBtn: "บันทึกการตั้งค่าร้าน",
    ordersTitle: (n) => `คำสั่งซื้อจากลูกค้า (${n})`,
    refreshBtn: "รีเฟรช",
    noOrdersTitle: "ยังไม่มีคำสั่งซื้อ",
    noOrdersDesc:
      "แชร์ลิงก์ร้านของคุณบนโปรไฟล์ TikTok, Instagram, Facebook หรือ LINE เมื่อลูกค้ากดสั่งซื้อจากตะกร้า ออเดอร์จะเด้งขึ้นมาที่นี่ทันที!",
    addressPrefix: "ที่อยู่จัดส่ง:",
    statusLabels: {
      new: "ออเดอร์ใหม่",
      paid: "ชำระเงินแล้ว",
      shipped: "จัดส่งแล้ว",
      completed: "เสร็จสมบูรณ์",
      cancelled: "ยกเลิก",
    },
  },
  he: {
    badge: "חנות אונליין מובנית בחשבון (בלי צורך ב-Shopify או בניית אתר!)",
    subtitle: (n) => `כל ${n} המוצרים הפעילים מכל סריקות המדפים שלך זמינים למכירה בקישור קבוע אחד:`,
    copyBtn: "העתק קישור לחנות",
    copiedBtn: "הקישור הועתק!",
    openLiveBtn: "פתח חנות חיה",
    formTitle: "מיתוג החנות ודרכי תשלום ללקוחות",
    savedBanner: "הגדרות החנות נשמרו בהצלחה! הקישור החי שלך מעודכן.",
    storeName: "שם החנות",
    slugLabel: "כתובת קבועה לחנות (/s/your-slug)",
    taglineLabel: "משפט תיאור קצר (Tagline)",
    whatsappLabel: "מספר WhatsApp להזמנות",
    lineLabel: "LINE ID (תאילנד)",
    promptpayLabel: "PromptPay ID / טלפון (תאילנד)",
    currencyLabel: "מטבע תצוגה",
    stripeLabel: "קישור תשלום Stripe / PayPal (אופציונלי — ארה״ב ועולמי)",
    saveBtn: "שמור הגדרות חנות",
    ordersTitle: (n) => `הזמנות נכנסות מלקוחות (${n})`,
    refreshBtn: "רענן",
    noOrdersTitle: "אין עדיין הזמנות",
    noOrdersDesc:
      "שתף את קישור החנות בטיקטוק, באינסטגרם, בווטסאפ או ב-LINE. ברגע שקונה מבצע הזמנה מהעגלה — היא מופיעה כאן מיד!",
    addressPrefix: "כתובת למשלוח:",
    statusLabels: {
      new: "חדשה",
      paid: "שולמה",
      shipped: "נשלחה",
      completed: "הושלמה",
      cancelled: "בוטלה",
    },
  },
};

export const SellerStoreOrdersView: React.FC = () => {
  const { lang } = useI18n();
  const c = STORE_COPY[lang];
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState<StoreProfile | null>(null);
  const [productCount, setProductCount] = useState(0);
  const [orders, setOrders] = useState<StoreOrder[]>([]);

  // Form drafts
  const [storeName, setStoreName] = useState("");
  const [storeSlug, setStoreSlug] = useState("");
  const [tagline, setTagline] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [lineId, setLineId] = useState("");
  const [promptpay, setPromptpay] = useState("");
  const [stripeLink, setStripeLink] = useState("");
  const [currency, setCurrency] = useState("USD");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [stRes, ordRes] = await Promise.all([api.getMyStore(), api.listOrders()]);
      const p = stRes.profile;
      setProfile(p);
      setProductCount(stRes.published_product_count);
      setOrders(ordRes.orders);

      setStoreName(p.store_name);
      setStoreSlug(p.store_slug);
      setTagline(p.tagline);
      setWhatsapp(p.whatsapp_number);
      setLineId(p.line_id);
      setPromptpay(p.promptpay_id);
      setStripeLink(p.stripe_payment_link);
      setCurrency(p.currency || "USD");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    setError(null);
    try {
      const res = await api.updateMyStore({
        store_name: storeName,
        store_slug: storeSlug,
        tagline,
        whatsapp_number: whatsapp,
        line_id: lineId,
        promptpay_id: promptpay,
        stripe_payment_link: stripeLink,
        currency,
      });
      setProfile(res.profile);
      setStoreSlug(res.profile.store_slug);
      setBanner(c.savedBanner);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save store settings");
    } finally {
      setSaving(false);
    }
  };

  const handleOrderStatus = async (orderId: string, status: StoreOrder["status"]) => {
    const res = await api.updateOrderStatus(orderId, status);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
  };

  if (loading || !profile) {
    return (
      <div className="p-12 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
      </div>
    );
  }

  const publicStoreUrl = `${window.location.origin}/s/${profile.store_slug}`;

  return (
    <div className="space-y-6">
      {/* Live Instant Storefront Banner (No Shopify/WooCommerce needed!) */}
      <div className="rounded-3xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white p-6 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-bold bg-white/15 inline-flex items-center gap-1.5 px-3 py-1 rounded-full">
            <Store className="w-3.5 h-3.5" />
            {c.badge}
          </div>
          <h2 className="text-2xl font-black">{profile.store_name}</h2>
          <p className="text-xs text-indigo-100">{c.subtitle(productCount)}</p>
          <div className="text-xs font-mono bg-slate-950/30 px-3 py-1.5 rounded-xl inline-block mt-1" dir="ltr">
            {publicStoreUrl}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(publicStoreUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className="px-4 py-2.5 rounded-xl bg-white text-indigo-700 font-bold text-xs flex items-center gap-1.5 shadow-sm hover:bg-indigo-50"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? c.copiedBtn : c.copyBtn}
          </button>
          <a
            href={publicStoreUrl}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center gap-1.5"
          >
            <ExternalLink className="w-4 h-4" />
            {c.openLiveBtn}
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Store Branding & Payments Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4"
        >
          <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
            <Store className="w-4 h-4 text-indigo-600" />
            {c.formTitle}
          </div>

          {banner && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {banner}
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">{c.storeName}</label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">{c.slugLabel}</label>
              <input
                type="text"
                value={storeSlug}
                onChange={(e) => setStoreSlug(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                dir="ltr"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">{c.taglineLabel}</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">{c.whatsappLabel}</label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+15551234567"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">{c.lineLabel}</label>
              <input
                type="text"
                value={lineId}
                onChange={(e) => setLineId(e.target.value)}
                placeholder="@myshop_th"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">{c.promptpayLabel}</label>
              <input
                type="text"
                value={promptpay}
                onChange={(e) => setPromptpay(e.target.value)}
                placeholder="081-234-5678"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">{c.currencyLabel}</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="USD">USD ($)</option>
                <option value="THB">THB (฿)</option>
                <option value="ILS">ILS (₪)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">{c.stripeLabel}</label>
              <input
                type="url"
                value={stripeLink}
                onChange={(e) => setStripeLink(e.target.value)}
                placeholder="https://buy.stripe.com/..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                dir="ltr"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {c.saveBtn}
          </button>
        </form>

        {/* Incoming Orders Dashboard */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-indigo-600" />
              {c.ordersTitle(orders.length)}
            </div>
            <button
              onClick={loadAll}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              {c.refreshBtn}
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="p-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">{c.noOrdersTitle}</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">{c.noOrdersDesc}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black text-indigo-700">{ord.id}</span>
                      <span className="text-xs font-bold text-slate-900">{ord.buyer_name}</span>
                      <span className="text-xs text-slate-500">({ord.buyer_contact})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-slate-900">
                        {formatMoney(ord.total_amount, ord.currency)}
                      </span>
                      <select
                        value={ord.status}
                        onChange={(e) =>
                          handleOrderStatus(ord.id, e.target.value as StoreOrder["status"])
                        }
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${
                          ord.status === "new"
                            ? "bg-amber-50 border-amber-300 text-amber-800"
                            : ord.status === "paid"
                            ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                            : ord.status === "shipped"
                            ? "bg-indigo-50 border-indigo-300 text-indigo-800"
                            : "bg-slate-100 border-slate-200 text-slate-700"
                        }`}
                      >
                        <option value="new">{c.statusLabels.new}</option>
                        <option value="paid">{c.statusLabels.paid}</option>
                        <option value="shipped">{c.statusLabels.shipped}</option>
                        <option value="completed">{c.statusLabels.completed}</option>
                        <option value="cancelled">{c.statusLabels.cancelled}</option>
                      </select>
                    </div>
                  </div>

                  {ord.buyer_address && (
                    <div className="text-[11px] text-slate-600">
                      {c.addressPrefix} {ord.buyer_address}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {ord.items.map((it, idx) => (
                      <span
                        key={idx}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700"
                      >
                        {it.quantity}× {it.title}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
