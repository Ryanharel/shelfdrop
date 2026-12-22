import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Share2,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { formatMoney, getActiveProductImage } from "../api";
import { useI18n, type Lang } from "../i18n";
import type { ProductItem, ScanRecord } from "../types";

interface StorefrontProps {
  scan: ScanRecord;
  focusedProduct: ProductItem | null;
  onSelectProduct: (product: ProductItem | null) => void;
  onBackToStudio: () => void;
}

const SF_COPY: Record<
  Lang,
  {
    allCat: string;
    generalCat: string;
    backToStore: (name: string) => string;
    copiedLink: string;
    copyProductLink: string;
    addToCart: string;
    highlightsTitle: string;
    howToUseTitle: string;
    specsTitle: string;
    socialTitle: string;
    copied: string;
    copy: string;
    viewOfficialWeb: string;
    heroBadge: string;
    heroSub: (n: number) => string;
    shareStoreLink: string;
    backToEdit: string;
    originalBrand: string;
    buyBtn: string;
  }
> = {
  en: {
    allCat: "All",
    generalCat: "General",
    backToStore: (name) => `Back to ${name}`,
    copiedLink: "Link copied!",
    copyProductLink: "Copy Product Link",
    addToCart: "Add to Cart",
    highlightsTitle: "Key Highlights",
    howToUseTitle: "Care / How to Use",
    specsTitle: "Specifications",
    socialTitle: "Ready TikTok / Instagram Caption",
    copied: "Copied!",
    copy: "Copy",
    viewOfficialWeb: "View official product source online",
    heroBadge: "Ready-to-share social storefront for TikTok, Instagram & WhatsApp",
    heroSub: (n) => `${n} products ready to order • Generated automatically by ShelfDrop AI`,
    shareStoreLink: "Share Shop Link",
    backToEdit: "Back to Editor",
    originalBrand: "Authentic",
    buyBtn: "View →",
  },
  th: {
    allCat: "ทั้งหมด",
    generalCat: "ทั่วไป",
    backToStore: (name) => `กลับไปหน้าร้าน (${name})`,
    copiedLink: "คัดลอกลิงก์แล้ว!",
    copyProductLink: "คัดลอกลิงก์สินค้า",
    addToCart: "เพิ่มลงตะกร้า",
    highlightsTitle: "จุดเด่นสินค้า",
    howToUseTitle: "วิธีใช้ / การดูแลรักษา",
    specsTitle: "รายละเอียดสินค้า",
    socialTitle: "แคปชั่นพร้อมโพสต์ TikTok / IG",
    copied: "คัดลอกแล้ว!",
    copy: "คัดลอก",
    viewOfficialWeb: "ดูข้อมูลสินค้าจากแหล่งทางการ",
    heroBadge: "หน้าร้านโซเชียลพร้อมแชร์บน TikTok, Instagram และ LINE",
    heroSub: (n) => `สินค้าพร้อมสั่งซื้อ ${n} รายการ • สร้างอัตโนมัติด้วย ShelfDrop AI`,
    shareStoreLink: "แชร์ลิงก์หน้าร้าน",
    backToEdit: "กลับไปหน้าแก้ไข",
    originalBrand: "สินค้าแท้",
    buyBtn: "ดูสินค้า →",
  },
  he: {
    allCat: "הכל",
    generalCat: "כללי",
    backToStore: (name) => `חזרה לחנות (${name})`,
    copiedLink: "הקישור הועתק!",
    copyProductLink: "העתק קישור למוצר",
    addToCart: "הוסף לעגלה",
    highlightsTitle: "יתרונות מרכזיים",
    howToUseTitle: "אופן שימוש / הוראות טיפול",
    specsTitle: "מפרט",
    socialTitle: "פוסט מוכן לטיקטוק / אינסטגרם",
    copied: "הועתק!",
    copy: "העתק",
    viewOfficialWeb: "מידע ומקור רשמי על המוצר ברשת",
    heroBadge: "חנות חברתית מוכנה לשיתוף בביו של טיקטוק, אינסטגרם ובווטסאפ",
    heroSub: (n) => `${n} מוצרים זמינים להזמנה מיידית • נוצר אוטומטית ע״י ShelfDrop AI`,
    shareStoreLink: "שתף קישור לחנות",
    backToEdit: "חזרה לעריכה",
    originalBrand: "מקורי",
    buyBtn: "לפרטים ←",
  },
};

export const StorefrontView: React.FC<StorefrontProps> = ({
  scan,
  focusedProduct,
  onSelectProduct,
  onBackToStudio,
}) => {
  const { lang } = useI18n();
  const c = SF_COPY[lang];
  const [activeCategory, setActiveCategory] = useState<string>("__ALL__");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [selectedGalleryUrl, setSelectedGalleryUrl] = useState<string | null>(null);

  const publishedProducts = useMemo(
    () => scan.products.filter((p) => p.published),
    [scan.products]
  );

  const categories = useMemo(() => {
    const set = new Set(publishedProducts.map((p) => p.category || c.generalCat));
    return ["__ALL__", ...Array.from(set)];
  }, [publishedProducts, c.generalCat]);

  const filtered = useMemo(() => {
    if (activeCategory === "__ALL__") return publishedProducts;
    return publishedProducts.filter((p) => (p.category || c.generalCat) === activeCategory);
  }, [publishedProducts, activeCategory, c.generalCat]);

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
    const primaryUrl = getActiveProductImage(focusedProduct);
    const gallery = Array.from(
      new Set([primaryUrl, ...(focusedProduct.web_image_candidates || [])].filter(Boolean))
    ).slice(0, 6);
    const activeImg = selectedGalleryUrl && gallery.includes(selectedGalleryUrl) ? selectedGalleryUrl : primaryUrl;

    return (
      <div className="min-h-[82vh] bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl overflow-hidden shadow-xl">
        <div className="max-w-4xl mx-auto p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
            <button
              onClick={() => {
                setSelectedGalleryUrl(null);
                onSelectProduct(null);
              }}
              className="text-sm font-semibold text-indigo-200 hover:text-white flex items-center gap-1.5 min-h-[40px]"
            >
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
              {c.backToStore(scan.store_name)}
            </button>
            <button
              onClick={() => copyShareUrl(focusedProduct)}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 backdrop-blur-sm transition"
            >
              {copiedId === focusedProduct.id ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              {copiedId === focusedProduct.id ? c.copiedLink : c.copyProductLink}
            </button>
          </div>

          <div className="bg-white text-slate-900 rounded-3xl overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-2">
            {/* Multi-photo editorial gallery */}
            <div className="bg-slate-50 p-6 flex flex-col items-center justify-center gap-4">
              <div className="w-full aspect-square bg-white rounded-2xl border border-slate-100 p-4 flex items-center justify-center overflow-hidden">
                <img
                  src={activeImg}
                  alt={focusedProduct.title}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              {gallery.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1">
                  {gallery.map((u, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelectedGalleryUrl(u)}
                      className={`w-14 h-14 rounded-xl border-2 bg-white p-1 shrink-0 overflow-hidden transition ${
                        activeImg === u ? "border-indigo-600 ring-2 ring-indigo-500/20" : "border-slate-200"
                      }`}
                    >
                      <img src={u} alt="" className="w-full h-full object-contain" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center gap-2">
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

                <div className="text-3xl font-black text-indigo-700">
                  {formatMoney(focusedProduct.sell_price, focusedProduct.sell_currency)}
                </div>

                {focusedProduct.description && (
                  <p className="text-sm text-slate-700 leading-relaxed">{focusedProduct.description}</p>
                )}

                {focusedProduct.highlights && focusedProduct.highlights.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-extrabold text-slate-800">{c.highlightsTitle}</div>
                    <ul className="space-y-1 text-xs text-slate-600">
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
                  <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl">
                    <span className="font-bold text-slate-800">{c.howToUseTitle}: </span>
                    {focusedProduct.how_to_use}
                  </div>
                )}

                {focusedProduct.specs && (
                  <div className="text-xs text-slate-500">
                    <span className="font-bold text-slate-700">{c.specsTitle}: </span>
                    {focusedProduct.specs}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => addToCart(focusedProduct.id)}
                    className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    {c.addToCart}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`${focusedProduct.title} - ${formatMoney(focusedProduct.sell_price, focusedProduct.sell_currency)}`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    WhatsApp
                  </a>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      {c.socialTitle}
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
                      {copiedId === `caption-${focusedProduct.id}` ? c.copied : c.copy}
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
                    className="text-xs text-slate-500 hover:text-indigo-600 flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {c.viewOfficialWeb}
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
      <div className="rounded-3xl bg-gradient-to-l from-indigo-600 via-violet-600 to-fuchsia-600 text-white p-6 sm:p-8 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5" />
              {c.heroBadge}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{scan.store_name}</h1>
            <p className="text-indigo-100 text-sm">{c.heroSub(publishedProducts.length)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => copyShareUrl()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white text-indigo-700 font-bold text-sm hover:bg-indigo-50 flex items-center gap-1.5 shadow-sm transition"
            >
              {copiedId === "store" ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              {copiedId === "store" ? c.copiedLink : c.shareStoreLink}
            </button>
            <button
              onClick={onBackToStudio}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm backdrop-blur-sm transition"
            >
              {c.backToEdit}
            </button>
            {totalCartItems > 0 && (
              <div className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-emerald-500 text-white font-bold text-sm flex items-center gap-1.5 shadow-sm">
                <ShoppingBag className="w-4 h-4" />
                {totalCartItems}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
              activeCategory === cat
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            {cat === "__ALL__" ? c.allCat : cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {filtered.map((product) => (
          <div
            key={product.id}
            onClick={() => {
              setSelectedGalleryUrl(null);
              onSelectProduct(product);
            }}
            className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 shadow-sm hover:shadow-md transition overflow-hidden cursor-pointer flex flex-col group"
          >
            <div className="aspect-square bg-white p-4 overflow-hidden flex items-center justify-center">
              <img
                src={getActiveProductImage(product)}
                alt={product.title}
                className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
              />
            </div>
            <div className="p-4 border-t border-slate-100 flex-1 flex flex-col justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-indigo-600">{product.brand || c.originalBrand}</div>
                <h3 className="font-bold text-sm text-slate-900 line-clamp-2 leading-snug">
                  {product.title}
                </h3>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-lg font-black text-slate-900">
                  {formatMoney(product.sell_price, product.sell_currency)}
                </span>
                <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-lg">
                  {c.buyBtn}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
