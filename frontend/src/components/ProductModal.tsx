import React, { useRef, useState } from "react";
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  Save,
  Search,
  Share2,
  X,
} from "lucide-react";
import { api } from "../api";
import { useI18n, type Lang } from "../i18n";
import type { ImageMode, ProductItem } from "../types";

interface Props {
  product: ProductItem;
  onClose: () => void;
  onUpdated: (updated: ProductItem) => void;
  onOpenSharePage: (product: ProductItem) => void;
}

const MODAL_COPY: Record<
  Lang,
  {
    rowLabel: string;
    sharePage: string;
    studioLbl: string;
    cropLbl: string;
    webLbl: string;
    searchTitle: string;
    searchPlaceholder: string;
    searchBtn: string;
    pickPhotoTitle: string;
    sourcesTitle: string;
    titleLabel: string;
    brandLabel: string;
    variantLabel: string;
    categoryLabel: string;
    shelfPriceLabel: string;
    sellPriceLabel: string;
    facingsLabel: string;
    summaryLabel: string;
    descLabel: string;
    highlightsLabel: string;
    howToUseLabel: string;
    specsLabel: string;
    captionLabel: string;
    copied: string;
    copy: string;
    cancel: string;
    save: string;
  }
> = {
  en: {
    rowLabel: "Row",
    sharePage: "Share Product Page",
    studioLbl: "Clean Studio",
    cropLbl: "Original Crop",
    webLbl: "Official Web",
    searchTitle: "Search Official Photos & Details Online",
    searchPlaceholder: "e.g. Nike Club Fleece Hoodie Black or Nivea Cool Kick 150ml",
    searchBtn: "Search",
    pickPhotoTitle: "Official Web Gallery (tap to set as main photo):",
    sourcesTitle: "Official Retail Listings Found Online:",
    titleLabel: "Product Title",
    brandLabel: "Brand",
    variantLabel: "Variant / Color / Size",
    categoryLabel: "Category",
    shelfPriceLabel: "Source Price",
    sellPriceLabel: "Your Sell Price",
    facingsLabel: "Stock / Facings",
    summaryLabel: "Short Marketing Hook (1 sentence)",
    descLabel: "Professional Store Description",
    highlightsLabel: "Key Highlights (1 per line)",
    howToUseLabel: "Care Instructions / How to Use",
    specsLabel: "Specifications (Material / Volume / Fit)",
    captionLabel: "Ready TikTok / Instagram Post",
    copied: "Copied!",
    copy: "Copy",
    cancel: "Cancel",
    save: "Save Changes",
  },
  th: {
    rowLabel: "ชั้น",
    sharePage: "ดูหน้าสินค้าสำหรับแชร์",
    studioLbl: "ภาพสตูดิโอ",
    cropLbl: "ภาพตัดจากรูป",
    webLbl: "ภาพทางการจากเว็บ",
    searchTitle: "ค้นหาภาพทางการและรายละเอียดสินค้าบนเว็บ",
    searchPlaceholder: "เช่น Nike Hoodie Black หรือ Srichand Foundation",
    searchBtn: "ค้นหา",
    pickPhotoTitle: "แกลเลอรีภาพสินค้าจากเว็บ (แตะเพื่อเลือกเป็นภาพหลัก):",
    sourcesTitle: "แหล่งขายสินค้าที่พบบนเว็บ:",
    titleLabel: "ชื่อสินค้า",
    brandLabel: "แบรนด์",
    variantLabel: "รุ่น / สี / ขนาด",
    categoryLabel: "หมวดหมู่",
    shelfPriceLabel: "ราคาต้นทุน / ป้าย",
    sellPriceLabel: "ราคาขายของคุณ",
    facingsLabel: "จำนวนสินค้า",
    summaryLabel: "ประโยคโปรโมทสั้นๆ",
    descLabel: "คำอธิบายสินค้าแบบมืออาชีพ",
    highlightsLabel: "จุดเด่นสินค้า (บรรทัดละ 1 ข้อ)",
    howToUseLabel: "วิธีใช้ / การดูแลรักษา",
    specsLabel: "ข้อมูลจำเพาะ (วัสดุ / ปริมาณ / ขนาด)",
    captionLabel: "แคปชั่นพร้อมโพสต์ TikTok / IG",
    copied: "คัดลอกแล้ว!",
    copy: "คัดลอก",
    cancel: "ยกเลิก",
    save: "บันทึกการแก้ไข",
  },
  he: {
    rowLabel: "שורה",
    sharePage: "דף מוצר לשיתוף",
    studioLbl: "סטודיו נקי",
    cropLbl: "חיתוך מקורי",
    webLbl: "תמונה מהרשת",
    searchTitle: "חיפוש תמונות רשמיות ותיאור ברשת",
    searchPlaceholder: "לדוגמה: Nike Club Fleece Hoodie Black או Nivea Cool Kick 150ml",
    searchBtn: "חפש",
    pickPhotoTitle: "גלריית תמונות רשמיות מהרשת (לחץ לבחירת תמונה ראשית):",
    sourcesTitle: "דפי מכירה ומקורות רשמיים שנמצאו ברשת:",
    titleLabel: "שם המוצר",
    brandLabel: "מותג",
    variantLabel: "דגם / צבע / מידה / תכולה",
    categoryLabel: "קטגוריה",
    shelfPriceLabel: "מחיר מקור",
    sellPriceLabel: "מחיר המכירה שלך",
    facingsLabel: "כמות יחידות",
    summaryLabel: "משפט פתיחה מכירתי קצר",
    descLabel: "תיאור מוצר מקצועי לחנות",
    highlightsLabel: "יתרונות מרכזיים (שורה לכל נקודה)",
    howToUseLabel: "הוראות שימוש / טיפול וכביסה",
    specsLabel: "מפרט (בד / חומר / נפח / מידה)",
    captionLabel: "פוסט מוכן לטיקטוק / אינסטגרם",
    copied: "הועתק!",
    copy: "העתק",
    cancel: "ביטול",
    save: "שמור שינויים",
  },
};

export const ProductModal: React.FC<Props> = ({
  product,
  onClose,
  onUpdated,
  onOpenSharePage,
}) => {
  const { lang, t } = useI18n();
  const c = MODAL_COPY[lang];
  const [sku, setSku] = useState(product.sku);
  const [costPrice, setCostPrice] = useState(
    product.cost_price !== null && product.cost_price !== undefined ? String(product.cost_price) : ""
  );
  const [sourceStore, setSourceStore] = useState(product.source_store || "");
  const [binLocation, setBinLocation] = useState(product.bin_location || "");
  const [condition, setCondition] = useState(product.condition || "New");
  const [shippingProfile, setShippingProfile] = useState(product.shipping_profile || "");
  const [title, setTitle] = useState(product.title);
  const [brand, setBrand] = useState(product.brand);
  const [variant, setVariant] = useState(product.variant);
  const [category, setCategory] = useState(product.category);
  const [shortSummary, setShortSummary] = useState(product.short_summary || "");
  const [description, setDescription] = useState(product.description);
  const [highlightsText, setHighlightsText] = useState((product.highlights || []).join("\n"));
  const [howToUse, setHowToUse] = useState(product.how_to_use || "");
  const [specs, setSpecs] = useState(product.specs || "");
  const [shelfPrice, setShelfPrice] = useState(
    product.shelf_price !== null ? String(product.shelf_price) : ""
  );
  const [sellPrice, setSellPrice] = useState(String(product.sell_price || ""));
  const [facingCount, setFacingCount] = useState(String(product.facing_count));
  const [socialCaption, setSocialCaption] = useState(product.social_caption);
  const [selectedMode, setSelectedMode] = useState<ImageMode>(product.selected_image_mode);
  const [webImg, setWebImg] = useState<string | null | undefined>(product.web_image_url);
  const [sizes, setSizes] = useState<string[]>(product.sizes || []);
  const [colors, setColors] = useState<string[]>(product.colors || []);
  const [customSize, setCustomSize] = useState("");
  const [customColor, setCustomColor] = useState("");
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const extraPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState(
    `${product.brand ? product.brand + " " : ""}${product.title}`.trim()
  );

  const [saving, setSaving] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [copied, setCopied] = useState(false);
  const [currentProduct, setCurrentProduct] = useState<ProductItem>(product);

  const toggleChip = (list: string[], setList: (v: string[]) => void, val: string) => {
    setList(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const handleUploadExtraPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPhotos(true);
    try {
      const updated = await api.uploadProductPhotos(currentProduct.id, files);
      setCurrentProduct(updated);
      onUpdated(updated);
      if (updated.extra_photo_urls && updated.extra_photo_urls.length > 0 && !webImg) {
        setWebImg(updated.extra_photo_urls[0]);
        setSelectedMode("web");
      }
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await api.updateProduct(product.id, {
        sku: sku.trim() || product.sku,
        cost_price: costPrice ? parseFloat(costPrice) : null,
        source_store: sourceStore.trim(),
        bin_location: binLocation.trim(),
        condition: condition.trim() || "New",
        shipping_profile: shippingProfile.trim(),
        title,
        brand,
        variant,
        category,
        short_summary: shortSummary,
        description,
        highlights: highlightsText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        how_to_use: howToUse,
        specs,
        sizes,
        colors,
        shelf_price: shelfPrice ? parseFloat(shelfPrice) : null,
        sell_price: sellPrice ? parseFloat(sellPrice) : 0,
        facing_count: Math.max(1, parseInt(facingCount, 10) || 1),
        social_caption: socialCaption,
        selected_image_mode: selectedMode,
        web_image_url: webImg,
      });
      setCurrentProduct(updated);
      onUpdated(updated);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleCustomEnrich = async () => {
    setEnriching(true);
    try {
      const updated = await api.enrichProduct(product.id, searchQuery, lang);
      setCurrentProduct(updated);
      onUpdated(updated);
      if (updated.brand && !brand) setBrand(updated.brand);
      if (updated.variant && !variant) setVariant(updated.variant);
      if (updated.description && !description) setDescription(updated.description);
      if (updated.web_image_url) {
        setWebImg(updated.web_image_url);
        setSelectedMode("web");
      }
      if (updated.social_caption) setSocialCaption(updated.social_caption);
    } finally {
      setEnriching(false);
    }
  };

  const copyCaption = async () => {
    await navigator.clipboard.writeText(socialCaption);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const previewUrl =
    selectedMode === "web" && webImg
      ? webImg
      : selectedMode === "crop"
      ? currentProduct.crop_url
      : currentProduct.studio_crop_url;

  const galleryCandidates = Array.from(
    new Set(
      [
        webImg,
        ...(currentProduct.extra_photo_urls || []),
        ...(currentProduct.web_image_candidates || []),
      ].filter(Boolean) as string[]
    )
  ).slice(0, 10);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50">
          <div className="min-w-0">
            <div className="text-xs font-mono text-indigo-600 font-semibold">
              {currentProduct.sku} • {c.rowLabel} {currentProduct.shelf_row}
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
              {t.productProfileTitle}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenSharePage(currentProduct)}
              className="min-h-[40px] text-xs font-bold px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 flex items-center gap-1.5 transition"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{c.sharePage}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-500 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Photo Gallery & Web Search */}
          <div className="lg:col-span-5 space-y-4">
            <div className="aspect-square rounded-2xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center p-4 shadow-sm">
              <img
                src={previewUrl}
                alt={title}
                className="max-h-full max-w-full object-contain"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = currentProduct.studio_crop_url;
                }}
              />
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "web", label: c.webLbl, disabled: !webImg },
                  { id: "studio", label: c.studioLbl, disabled: false },
                  { id: "crop", label: c.cropLbl, disabled: false },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={opt.disabled}
                  onClick={() => setSelectedMode(opt.id)}
                  className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-bold border transition ${
                    selectedMode === opt.id
                      ? "bg-indigo-600 border-indigo-600 text-white shadow-sm"
                      : opt.disabled
                      ? "bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Official Web + Seller Extra Angle Photo Gallery */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#111315]">{c.pickPhotoTitle}</div>
                <input
                  ref={extraPhotoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    handleUploadExtraPhotos(e.target.files);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingPhotos}
                  onClick={() => extraPhotoInputRef.current?.click()}
                  className="min-h-[34px] px-2.5 rounded-[8px] border border-[#111315]/20 bg-white hover:bg-[#FAF9F6] text-[#111315] text-[11px] font-medium flex items-center gap-1 transition-colors"
                >
                  {uploadingPhotos ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {lang === "he"
                      ? "+ הוסף זוויות צילום"
                      : lang === "th"
                      ? "+ เพิ่มรูปหลายมุม"
                      : "+ Add Angle Photos"}
                  </span>
                </button>
              </div>
              {galleryCandidates.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {galleryCandidates.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setWebImg(imgUrl);
                        setSelectedMode("web");
                      }}
                      className={`aspect-square rounded-[10px] border bg-white p-1 overflow-hidden transition-colors ${
                        selectedMode === "web" && webImg === imgUrl
                          ? "border-[#111315] ring-1 ring-[#111315]"
                          : "border-[#111315]/15 hover:border-[#111315]/40"
                      }`}
                    >
                      <img src={imgUrl} alt="" className="w-full h-full object-contain" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Re-Search Web Box */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-indigo-600" />
                {c.searchTitle}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={c.searchPlaceholder}
                  className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                  dir="ltr"
                />
                <button
                  type="button"
                  onClick={handleCustomEnrich}
                  disabled={enriching}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                >
                  {enriching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  {c.searchBtn}
                </button>
              </div>
            </div>

            {/* Verified Official Retail Sources */}
            {currentProduct.web_matches.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-700">{c.sourcesTitle}</div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {currentProduct.web_matches.slice(0, 5).map((m, idx) => (
                    <a
                      key={idx}
                      href={m.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block p-2.5 rounded-xl border border-slate-200 hover:border-indigo-300 bg-white transition"
                    >
                      <div className="text-xs font-bold text-indigo-700 flex items-center justify-between gap-1">
                        <span className="truncate">{m.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </div>
                      {m.snippet && <div className="text-[11px] text-slate-500 mt-0.5 truncate">{m.snippet}</div>}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Editable Professional Storefront Profile */}
          <div className="lg:col-span-7 space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{c.titleLabel}</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.brandLabel}</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.variantLabel}</label>
                <input
                  type="text"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.categoryLabel}</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            {/* Apparel / Product Size & Color Variants (exported automatically to Shopify / Woo / Shopee / eBay / Amazon) */}
            <div className="p-3.5 rounded-[12px] bg-[#FAF9F6] border border-[#111315]/10 space-y-3">
              <div className="text-xs font-semibold text-[#111315]">
                {lang === "he"
                  ? "וריאנטים — מידות וצבעים (מיוצא אוטומטית ל-Shopify / Shopee / Woo / eBay)"
                  : lang === "th"
                  ? "ตัวเลือกสินค้า — ไซส์และสี (ส่งออกอัตโนมัติไปยัง Shopee / Shopify / Woo)"
                  : "Variants — Sizes & Colors (exported as variant rows to Shopify, Shopee, Woo & eBay)"}
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#4B525A]">
                  {lang === "he" ? "מידות:" : lang === "th" ? "ไซส์:" : "Sizes:"}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {["XS", "S", "M", "L", "XL", "XXL", "Free Size", "38", "39", "40", "41", "42", "43"].map((sz) => {
                    const active = sizes.includes(sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => toggleChip(sizes, setSizes, sz)}
                        className={`min-h-[30px] px-2.5 rounded-[7px] text-[11px] font-mono-num font-medium border transition-colors ${
                          active
                            ? "bg-[#111315] border-[#111315] text-white"
                            : "bg-white border-[#111315]/15 text-[#4B525A] hover:border-[#111315]/40"
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={customSize}
                      onChange={(e) => setCustomSize(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && customSize.trim()) {
                          e.preventDefault();
                          if (!sizes.includes(customSize.trim())) setSizes([...sizes, customSize.trim()]);
                          setCustomSize("");
                        }
                      }}
                      placeholder={lang === "he" ? "+ מידה" : lang === "th" ? "+ เพิ่มไซส์" : "+ Custom"}
                      className="w-20 px-2 py-1 rounded-[7px] border border-[#111315]/15 bg-white text-[11px]"
                    />
                    {customSize.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!sizes.includes(customSize.trim())) setSizes([...sizes, customSize.trim()]);
                          setCustomSize("");
                        }}
                        className="p-1 rounded-[7px] bg-[#111315] text-white"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#4B525A]">
                  {lang === "he" ? "צבעים:" : lang === "th" ? "สี:" : "Colors:"}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {["Black", "White", "Navy", "Beige", "Grey", "Red", "Olive", "Pink"].map((clr) => {
                    const active = colors.includes(clr);
                    return (
                      <button
                        key={clr}
                        type="button"
                        onClick={() => toggleChip(colors, setColors, clr)}
                        className={`min-h-[30px] px-2.5 rounded-[7px] text-[11px] font-medium border transition-colors ${
                          active
                            ? "bg-[#C93D1D] border-[#C93D1D] text-white"
                            : "bg-white border-[#111315]/15 text-[#4B525A] hover:border-[#111315]/40"
                        }`}
                      >
                        {clr}
                      </button>
                    );
                  })}
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={customColor}
                      onChange={(e) => setCustomColor(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && customColor.trim()) {
                          e.preventDefault();
                          if (!colors.includes(customColor.trim())) setColors([...colors, customColor.trim()]);
                          setCustomColor("");
                        }
                      }}
                      placeholder={lang === "he" ? "+ צבע" : lang === "th" ? "+ เพิ่มสี" : "+ Color"}
                      className="w-20 px-2 py-1 rounded-[7px] border border-[#111315]/15 bg-white text-[11px]"
                    />
                    {customColor.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!colors.includes(customColor.trim())) setColors([...colors, customColor.trim()]);
                          setCustomColor("");
                        }}
                        className="p-1 rounded-[7px] bg-[#C93D1D] text-white"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-[12px] bg-[#FAF9F6] border border-[#111315]/10">
              <div>
                <label className="block text-xs font-medium text-[#4B525A] mb-1">SKU</label>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white font-mono-num text-xs text-[#111315]"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B525A] mb-1">
                  {lang === "he" ? "עלות רכישה" : lang === "th" ? "ต้นทุน" : "Cost"} ({currentProduct.sell_currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white font-mono-num text-xs"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B525A] mb-1">
                  {lang === "he" ? "מקור קנייה" : lang === "th" ? "แหล่งซื้อ" : "Source"}
                </label>
                <input
                  type="text"
                  value={sourceStore}
                  onChange={(e) => setSourceStore(e.target.value)}
                  placeholder="Target / 7-Eleven"
                  className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B525A] mb-1">
                  {lang === "he" ? "מיקום (Bin #)" : lang === "th" ? "ชั้น / กล่อง #" : "Bin #"}
                </label>
                <input
                  type="text"
                  value={binLocation}
                  onChange={(e) => setBinLocation(e.target.value)}
                  placeholder="A3"
                  className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B525A] mb-1">
                  {lang === "he" ? "מצב מוצר" : lang === "th" ? "สภาพสินค้า" : "Condition"}
                </label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white text-xs"
                >
                  <option value="New">New</option>
                  <option value="Like New">Like New</option>
                  <option value="Good">Good</option>
                  <option value="Pre-owned">Pre-owned</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B525A] mb-1">
                  {lang === "he" ? "פרופיל משלוח" : lang === "th" ? "โปรไฟล์ส่ง" : "Shipping"}
                </label>
                <input
                  type="text"
                  value={shippingProfile}
                  onChange={(e) => setShippingProfile(e.target.value)}
                  placeholder="0-1 lb"
                  className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {c.shelfPriceLabel} ({currentProduct.shelf_currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={shelfPrice}
                  onChange={(e) => setShelfPrice(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-emerald-700 mb-1">
                  {c.sellPriceLabel} ({currentProduct.sell_currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={sellPrice}
                  onChange={(e) => setSellPrice(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm font-bold"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.facingsLabel}</label>
                <input
                  type="number"
                  min={1}
                  value={facingCount}
                  onChange={(e) => setFacingCount(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  dir="ltr"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{c.summaryLabel}</label>
              <input
                type="text"
                value={shortSummary}
                onChange={(e) => setShortSummary(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{c.descLabel}</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{c.highlightsLabel}</label>
              <textarea
                rows={3}
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.howToUseLabel}</label>
                <input
                  type="text"
                  value={howToUse}
                  onChange={(e) => setHowToUse(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.specsLabel}</label>
                <input
                  type="text"
                  value={specs}
                  onChange={(e) => setSpecs(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-[12px] bg-[#FAF9F6] border border-[#111315]/10 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#111315] flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5 text-[#4B525A]" />
                  {c.captionLabel}
                </label>
                <button
                  type="button"
                  onClick={copyCaption}
                  className="text-xs font-medium text-[#111315] hover:underline flex items-center gap-1"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? c.copied : c.copy}
                </button>
              </div>
              <textarea
                rows={3}
                value={socialCaption}
                onChange={(e) => setSocialCaption(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white text-xs"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700"
          >
            {c.cancel}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-2 shadow-sm"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {c.save}
          </button>
        </div>
      </div>
    </div>
  );
};
