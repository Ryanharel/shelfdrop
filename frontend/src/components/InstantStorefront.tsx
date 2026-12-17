import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  CreditCard,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  X,
} from "lucide-react";
import { api, formatMoney, getActiveProductImage } from "../api";
import { LanguageSwitcher } from "../i18n";
import type { ProductItem, StoreOrder, StoreProfile } from "../types";

interface Props {
  slug: string;
}

export const InstantStorefront: React.FC<Props> = ({ slug }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<StoreProfile | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);

  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("All");
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [showCart, setShowCart] = useState(false);

  // Checkout form state
  const [buyerName, setBuyerName] = useState("");
  const [buyerContact, setBuyerContact] = useState("");
  const [buyerAddress, setBuyerAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("direct_order");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<{
    order: StoreOrder;
    stripe_payment_link: string;
    promptpay_id: string;
  } | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getPublicInstantStore(slug)
      .then((res) => {
        setProfile(res.profile);
        setProducts(res.products);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Store not found"))
      .finally(() => setLoading(false));
  }, [slug]);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(products.map((p) => p.category || "General")))],
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (cat !== "All" && p.category !== cat) return false;
      if (q && !`${p.title} ${p.brand} ${p.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, cat, search]);

  const cartLines = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([pid, qty]) => {
        const prod = products.find((p) => p.id === pid);
        return prod ? { product: prod, qty } : null;
      })
      .filter(Boolean) as { product: ProductItem; qty: number }[];
  }, [cart, products]);

  const totalCount = cartLines.reduce((acc, l) => acc + l.qty, 0);
  const totalAmount = cartLines.reduce((acc, l) => acc + l.qty * (l.product.sell_price || 0), 0);
  const storeCurrency = products[0]?.sell_currency || profile?.currency || "USD";

  const updateQty = (pid: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[pid] || 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[pid];
      else copy[pid] = next;
      return copy;
    });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || cartLines.length === 0) return;
    setSubmitting(true);
    try {
      const res = await api.placePublicOrder(profile.store_slug, {
        buyer_name: buyerName,
        buyer_contact: buyerContact,
        buyer_address: buyerAddress,
        payment_method: paymentMethod,
        note,
        items: cartLines.map((l) => ({
          product_id: l.product.id,
          title: l.product.title,
          sku: l.product.sku,
          quantity: l.qty,
          unit_price: l.product.sell_price,
          image_url: getActiveProductImage(l.product),
        })),
      });
      setPlacedOrder({
        order: res.order,
        stripe_payment_link: res.stripe_payment_link,
        promptpay_id: res.promptpay_id,
      });
      setCart({});
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center max-w-md space-y-3">
          <Store className="w-10 h-10 text-slate-400 mx-auto" />
          <h1 className="text-xl font-black text-slate-900">Store Not Found</h1>
          <p className="text-sm text-slate-500">{error || "This ShelfDrop storefront does not exist."}</p>
          <a href="/" className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
            Go to ShelfDrop AI
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Storefront Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-black text-base text-slate-900 truncate">{profile.store_name}</h1>
              <p className="text-[11px] text-slate-500 truncate">{profile.tagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <button
              onClick={() => {
                setPlacedOrder(null);
                setShowCart(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Cart ({totalCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <section className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white py-10 px-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Instant Shop • {products.length} verified items in stock
            </div>
            <h2 className="text-3xl font-black tracking-tight">{profile.store_name}</h2>
            <p className="text-sm text-indigo-100">{profile.tagline}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {profile.line_id && (
              <a
                href={`https://line.me/R/ti/p/~${profile.line_id.replace(/^@/, "")}`}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 rounded-xl bg-[#06C755] hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <MessageCircle className="w-4 h-4" />
                LINE: {profile.line_id}
              </a>
            )}
            {profile.whatsapp_number && (
              <a
                href={`https://wa.me/${profile.whatsapp_number.replace(/\D/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Search & Categories */}
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products in this store..."
              className="w-full ps-9 pe-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                  cat === c
                    ? "bg-slate-900 text-white"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        {filtered.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-sm text-slate-500">
            No products listed in this store yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {filtered.map((p) => {
              const qtyInCart = cart[p.id] || 0;
              return (
                <div
                  key={p.id}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-300 shadow-sm hover:shadow-md transition overflow-hidden flex flex-col"
                >
                  <div
                    onClick={() => setSelectedProduct(p)}
                    className="aspect-square bg-white p-3 cursor-pointer flex items-center justify-center overflow-hidden"
                  >
                    <img
                      src={getActiveProductImage(p)}
                      alt={p.title}
                      className="w-full h-full object-contain hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                  <div className="p-3.5 border-t border-slate-100 flex-1 flex flex-col justify-between gap-2.5">
                    <div onClick={() => setSelectedProduct(p)} className="cursor-pointer space-y-1">
                      <div className="text-[11px] font-bold text-indigo-600">{p.brand || "Featured"}</div>
                      <h3 className="font-bold text-xs sm:text-sm text-slate-900 line-clamp-2 leading-snug">
                        {p.title}
                      </h3>
                      {(p.short_summary || p.description) && (
                        <p className="text-[11px] text-slate-500 line-clamp-2">
                          {p.short_summary || p.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-base sm:text-lg font-black text-slate-900">
                        {formatMoney(p.sell_price, p.sell_currency || storeCurrency)}
                      </span>
                      {qtyInCart > 0 ? (
                        <div className="flex items-center gap-1.5 bg-indigo-50 rounded-xl p-1 border border-indigo-200">
                          <button
                            onClick={() => updateQty(p.id, -1)}
                            className="p-1 rounded-lg bg-white text-indigo-700 hover:bg-indigo-100"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-black text-indigo-900 px-1">{qtyInCart}</span>
                          <button
                            onClick={() => updateQty(p.id, 1)}
                            className="p-1 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => updateQty(p.id, 1)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 transition"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          Add
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Product Detail Quick Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden grid grid-cols-1 sm:grid-cols-2">
            <div className="bg-slate-50 p-6 flex items-center justify-center relative">
              <img
                src={getActiveProductImage(selectedProduct)}
                alt={selectedProduct.title}
                className="max-h-72 object-contain"
              />
            </div>
            <div className="p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-indigo-600">{selectedProduct.brand}</span>
                  <button
                    onClick={() => setSelectedProduct(null)}
                    className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <h3 className="text-lg font-black text-slate-900 leading-snug">
                  {selectedProduct.title}
                </h3>
                <div className="text-2xl font-black text-indigo-600">
                  {formatMoney(selectedProduct.sell_price, selectedProduct.sell_currency || storeCurrency)}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {selectedProduct.description || selectedProduct.short_summary}
                </p>
                {selectedProduct.highlights && selectedProduct.highlights.length > 0 && (
                  <ul className="space-y-1 text-xs text-slate-700 bg-indigo-50/60 p-3 rounded-xl">
                    {selectedProduct.highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {selectedProduct.specs && (
                  <div className="text-[11px] font-mono text-slate-500">{selectedProduct.specs}</div>
                )}
              </div>

              <button
                onClick={() => {
                  updateQty(selectedProduct.id, 1);
                  setSelectedProduct(null);
                  setShowCart(true);
                }}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <ShoppingBag className="w-4 h-4" />
                Add to Cart & Checkout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cart & Direct Order Checkout Drawer */}
      {showCart && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="font-black text-base text-slate-900 flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-indigo-600" />
                Checkout ({totalCount} items)
              </div>
              <button onClick={() => setShowCart(false)} className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {placedOrder ? (
                <div className="space-y-4 text-center py-6">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h3 className="text-xl font-black text-slate-900">Order Placed!</h3>
                  <div className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 inline-block px-3 py-1 rounded-full">
                    {placedOrder.order.id}
                  </div>
                  <p className="text-sm text-slate-600">
                    Thank you, <strong>{placedOrder.order.buyer_name}</strong>! Your order for{" "}
                    <strong>{formatMoney(placedOrder.order.total_amount, placedOrder.order.currency)}</strong>{" "}
                    has been sent directly to {profile.store_name}.
                  </p>

                  {placedOrder.stripe_payment_link && (
                    <a
                      href={placedOrder.stripe_payment_link}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md"
                    >
                      <CreditCard className="w-4 h-4" />
                      Pay Now by Card / Apple Pay
                    </a>
                  )}

                  {placedOrder.promptpay_id && (
                    <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-blue-950 text-xs space-y-1">
                      <div className="font-extrabold flex items-center justify-center gap-1.5">
                        <QrCode className="w-4 h-4" />
                        PromptPay Thailand Transfer
                      </div>
                      <div className="text-base font-mono font-black">{placedOrder.promptpay_id}</div>
                      <div>Amount: {formatMoney(placedOrder.order.total_amount, placedOrder.order.currency)}</div>
                    </div>
                  )}

                  <button
                    onClick={() => setShowCart(false)}
                    className="w-full py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700"
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : cartLines.length === 0 ? (
                <div className="text-center py-12 text-sm text-slate-400">Your cart is empty.</div>
              ) : (
                <>
                  <div className="space-y-2.5">
                    {cartLines.map(({ product, qty }) => (
                      <div
                        key={product.id}
                        className="flex items-center gap-3 p-2.5 rounded-2xl border border-slate-200 bg-slate-50/50"
                      >
                        <img
                          src={getActiveProductImage(product)}
                          alt={product.title}
                          className="w-12 h-12 rounded-xl object-contain bg-white border border-slate-100 p-1"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{product.title}</div>
                          <div className="text-xs font-extrabold text-indigo-600">
                            {formatMoney(product.sell_price * qty, product.sell_currency || storeCurrency)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => updateQty(product.id, -1)}
                            className="p-1 rounded-lg bg-white border border-slate-200"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-bold px-1.5">{qty}</span>
                          <button
                            onClick={() => updateQty(product.id, 1)}
                            className="p-1 rounded-lg bg-white border border-slate-200"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900 text-white flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">Order Total</span>
                    <span className="text-xl font-black">{formatMoney(totalAmount, storeCurrency)}</span>
                  </div>

                  <form onSubmit={handlePlaceOrder} className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="Jane Doe"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Phone / WhatsApp / LINE ID *
                      </label>
                      <input
                        type="text"
                        required
                        value={buyerContact}
                        onChange={(e) => setBuyerContact(e.target.value)}
                        placeholder="+1 555-0199 or @line_id"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Shipping Address
                      </label>
                      <input
                        type="text"
                        value={buyerAddress}
                        onChange={(e) => setBuyerAddress(e.target.value)}
                        placeholder="Street, City, ZIP"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Payment Method</label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      >
                        <option value="direct_order">Direct Order (Seller Confirms)</option>
                        {profile.stripe_payment_link && <option value="stripe_card">Card / Apple Pay (Stripe)</option>}
                        {profile.promptpay_id && <option value="promptpay_th">PromptPay QR (Thailand)</option>}
                        <option value="cod">Cash on Delivery</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Note (Optional)</label>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Delivery instructions..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md transition"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      Place Order ({formatMoney(totalAmount, storeCurrency)})
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
