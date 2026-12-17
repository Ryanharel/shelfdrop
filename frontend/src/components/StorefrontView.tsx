import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Share2,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { formatMoney, getActiveProductImage } from "../api";
import type { ProductItem, ScanRecord } from "../types";

interface StorefrontProps {
  scan: ScanRecord;
  focusedProduct: ProductItem | null;
  onSelectProduct: (product: ProductItem | null) => void;
  onBackToStudio: () => void;
}

export const StorefrontView: React.FC<StorefrontProps> = ({
  scan,
  focusedProduct,
  onSelectProduct,
  onBackToStudio,
}) => {
  const [activeCategory, setActiveCategory] = useState<string>("הכל");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});

  const publishedProducts = useMemo(
    () => scan.products.filter((p) => p.published),
    [scan.products]
  );

  const categories = useMemo(() => {
    const set = new Set(publishedProducts.map((p) => p.category || "כללי"));
    return ["הכל", ...Array.from(set)];
  }, [publishedProducts]);

  const filtered = useMemo(() => {
    if (activeCategory === "הכל") return publishedProducts;
    return publishedProducts.filter((p) => p.category === activeCategory);
  }, [publishedProducts, activeCategory]);

  const totalCartItems = Object.values(cart).reduce((a, b) => a + b, 0);

  const copyShareUrl = async (product?: ProductItem) => {
    const origin = window.location.origin;
    const url = product ? `${origin}/p/${product.id}` : `${origin}/store/${scan.id}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(product ? product.id : "store");
    setTimeout(() => setCopiedId(null), 1800);
  };

  const copySocialPost = async (product: ProductItem) => {
    await navigator.clipboard.writeText(product.social_caption || product.title);
    setCopiedId(`caption-${product.id}`);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const addToCart = (productId: string) => {
    setCart((prev) => ({ ...prev, [productId]: (prev[productId] || 0) + 1 }));
  };

  if (focusedProduct) {
    const imgUrl = getActiveProductImage(focusedProduct);
    return (
      <div className="min-h-[82vh] bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl overflow-hidden shadow-xl">
        <div className="max-w-4xl mx-auto p-6 sm:p-8">
          <div className="flex items-center justify-between mb-6">
            <button
              onClick={() => onSelectProduct(null)}
              className="text-sm font-medium text-indigo-200 hover:text-white flex items-center gap-1.5"
            >
              <ArrowRight className="w-4 h-4" />
              חזרה לחנות ({scan.store_name})
            </button>
            <button
              onClick={() => copyShareUrl(focusedProduct)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 backdrop-blur-sm transition"
            >
              {copiedId === focusedProduct.id ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              {copiedId === focusedProduct.id ? "הקישור הועתק!" : "העתק קישור לדף המוצר"}
            </button>
          </div>

          <div className="bg-white text-slate-900 rounded-3xl overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-2">
            <div className="bg-slate-50 p-8 flex items-center justify-center">
              <img
                src={imgUrl}
                alt={focusedProduct.title}
                className="max-h-96 object-contain rounded-2xl"
              />
            </div>

            <div className="p-7 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  {focusedProduct.brand && (
                    <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">
                      {focusedProduct.brand}
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                    {focusedProduct.category}
                  </span>
                </div>

                <h1 className="text-2xl font-black text-slate-900 leading-tight">
                  {focusedProduct.title}
                </h1>

                {focusedProduct.variant && (
                  <div className="text-sm text-slate-500 font-medium">{focusedProduct.variant}</div>
                )}

                <div className="flex items-baseline gap-3 pt-1">
                  <span className="text-3xl font-black text-indigo-600">
                    {formatMoney(focusedProduct.sell_price, focusedProduct.sell_currency)}
                  </span>
                  {focusedProduct.sell_price > 0 && (
                    <span className="text-sm text-slate-400 line-through">
                      {formatMoney(
                        Math.round(focusedProduct.sell_price * 1.25),
                        focusedProduct.sell_currency
                      )}
                    </span>
                  )}
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">
                  {focusedProduct.description || focusedProduct.short_summary || focusedProduct.title}
                </p>

                {focusedProduct.highlights && focusedProduct.highlights.length > 0 && (
                  <div className="bg-indigo-50/60 border border-indigo-100 rounded-2xl p-3.5 space-y-1.5">
                    <div className="text-xs font-extrabold text-indigo-900">Key Highlights</div>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {focusedProduct.highlights.map((h, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {focusedProduct.how_to_use && (
                  <div className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100">
                    <span className="font-bold text-slate-800">How to Use: </span>
                    {focusedProduct.how_to_use}
                  </div>
                )}

                {focusedProduct.specs && (
                  <div className="text-[11px] font-mono text-slate-500">{focusedProduct.specs}</div>
                )}
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    onClick={() => addToCart(focusedProduct.id)}
                    className="py-3 px-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md transition"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Add to Cart {cart[focusedProduct.id] ? `(${cart[focusedProduct.id]})` : ""}
                  </button>
                  <a
                    href={`https://line.me/R/msg/text/?${encodeURIComponent(
                      `Hi! I'd like to order ${focusedProduct.title} (${formatMoney(
                        focusedProduct.sell_price,
                        focusedProduct.sell_currency
                      )})`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-3 px-3 rounded-2xl bg-[#06C755] hover:bg-[#05b24c] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    LINE (TH)
                  </a>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Hi! I'd like to order ${focusedProduct.title} (${formatMoney(
                        focusedProduct.sell_price,
                        focusedProduct.sell_currency
                      )})`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-3 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    WhatsApp
                  </a>
                </div>

                {/* TikTok / IG ready caption box */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      פוסט מוכן לטיקטוק / אינסטגרם
                    </span>
                    <button
                      onClick={() => copySocialPost(focusedProduct)}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                    >
                      {copiedId === `caption-${focusedProduct.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === `caption-${focusedProduct.id}` ? "הועתק!" : "העתק"}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 whitespace-pre-line">
                    {focusedProduct.social_caption}
                  </p>
                </div>

                {focusedProduct.web_matches.length > 0 && (
                  <a
                    href={focusedProduct.web_matches[0].url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-slate-400 hover:text-indigo-600 flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    מידע נוסף על המוצר ברשת
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Social Storefront Hero */}
      <div className="rounded-3xl bg-gradient-to-l from-indigo-600 via-violet-600 to-fuchsia-600 text-white p-6 sm:p-8 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5" />
              חנות חברתית מוכנה לשיתוף בביו של טיקטוק ואינסטגרם
            </div>
            <h1 className="text-3xl font-black tracking-tight">{scan.store_name}</h1>
            <p className="text-indigo-100 text-sm">
              {publishedProducts.length} מוצרים זמינים להזמנה מיידית • נוצר אוטומטית מתמונת מדף
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => copyShareUrl()}
              className="px-4 py-2.5 rounded-xl bg-white text-indigo-700 font-bold text-sm hover:bg-indigo-50 flex items-center gap-1.5 shadow-sm transition"
            >
              {copiedId === "store" ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              {copiedId === "store" ? "הקישור לחנות הועתק!" : "שתף קישור לחנות"}
            </button>
            <button
              onClick={onBackToStudio}
              className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm backdrop-blur-sm transition"
            >
              חזרה לעריכה
            </button>
            {totalCartItems > 0 && (
              <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500 text-white font-bold text-sm flex items-center gap-1.5 shadow-sm">
                <ShoppingBag className="w-4 h-4" />
                {totalCartItems}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Category pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
              activeCategory === cat
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Storefront product grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {filtered.map((product) => (
          <div
            key={product.id}
            onClick={() => onSelectProduct(product)}
            className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 shadow-sm hover:shadow-md transition overflow-hidden cursor-pointer flex flex-col group"
          >
            <div className="aspect-square bg-white p-3 overflow-hidden flex items-center justify-center">
              <img
                src={getActiveProductImage(product)}
                alt={product.title}
                className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
              />
            </div>
            <div className="p-3.5 border-t border-slate-100 flex-1 flex flex-col justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-indigo-600">{product.brand || "מקורי"}</div>
                <h3 className="font-bold text-sm text-slate-900 line-clamp-2 leading-snug">
                  {product.title}
                </h3>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-lg font-black text-slate-900">
                  {formatMoney(product.sell_price, product.sell_currency)}
                </span>
                <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-lg">
                  לרכישה ←
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
