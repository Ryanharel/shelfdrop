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
import type { StoreOrder, StoreProfile } from "../types";

export const SellerStoreOrdersView: React.FC = () => {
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
      setBanner("Storefront settings saved! Your live shop link is updated.");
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
            Built-In Instant Shop (No Shopify or Website Needed!)
          </div>
          <h2 className="text-2xl font-black">{profile.store_name}</h2>
          <p className="text-xs text-indigo-100">
            All {productCount} active products across all your shelf scans are live at one permanent link:
          </p>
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
            {copied ? "Copied Link!" : "Copy Shop Link"}
          </button>
          <a
            href={publicStoreUrl}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center gap-1.5"
          >
            <ExternalLink className="w-4 h-4" />
            Open Live Shop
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
            Instant Shop Branding & Checkout Links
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
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Store Name</label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Permanent Store URL Slug (/s/your-slug)
              </label>
              <input
                type="text"
                value={storeSlug}
                onChange={(e) => setStoreSlug(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                dir="ltr"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Store Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                WhatsApp Number
              </label>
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
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                LINE ID (Thailand)
              </label>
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
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                PromptPay ID / Phone (TH)
              </label>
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
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Currency</label>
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
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Stripe / PayPal Payment Link (Optional — US & Global)
              </label>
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
            Save Instant Shop Settings
          </button>
        </form>

        {/* Incoming Orders Dashboard */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-indigo-600" />
              Incoming Customer Orders ({orders.length})
            </div>
            <button
              onClick={loadAll}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Refresh
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="p-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">No orders yet</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Share your shop link in your TikTok, Instagram, LINE, or WhatsApp bio. When shoppers
                place an order from your cart, it appears right here instantly!
              </p>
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
                        <option value="new">New</option>
                        <option value="paid">Paid</option>
                        <option value="shipped">Shipped</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>

                  {ord.buyer_address && (
                    <div className="text-[11px] text-slate-600">Address: {ord.buyer_address}</div>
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
