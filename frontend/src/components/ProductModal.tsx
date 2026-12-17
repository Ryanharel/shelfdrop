import React, { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Save,
  Search,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import { api, getActiveProductImage } from "../api";
import { useI18n } from "../i18n";
import type { ImageMode, ProductItem } from "../types";

interface Props {
  product: ProductItem;
  onClose: () => void;
  onUpdated: (updated: ProductItem) => void;
  onOpenSharePage: (product: ProductItem) => void;
}

export const ProductModal: React.FC<Props> = ({
  product,
  onClose,
  onUpdated,
  onOpenSharePage,
}) => {
  const { t } = useI18n();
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
  const [searchQuery, setSearchQuery] = useState(
    `${product.brand ? product.brand + " " : ""}${product.title}`.trim()
  );

  const [saving, setSaving] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [copied, setCopied] = useState(false);
  const [currentProduct, setCurrentProduct] = useState<ProductItem>(product);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await api.updateProduct(product.id, {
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
      const updated = await api.enrichProduct(product.id, searchQuery);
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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div>
            <div className="text-xs font-mono text-indigo-600 font-semibold">
              {currentProduct.sku} • שורה {currentProduct.shelf_row}
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">{t.productProfileTitle}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenSharePage(currentProduct)}
              className="text-xs font-semibold px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 flex items-center gap-1.5 transition"
            >
              <Share2 className="w-3.5 h-3.5" />
              דף מוצר לשיתוף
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
        <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left column: Image selector + Web search */}
          <div className="lg:col-span-5 space-y-4">
            <div className="aspect-square bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden flex items-center justify-center p-3">
              <img
                src={previewUrl || getActiveProductImage(currentProduct)}
                alt={title}
                className="max-w-full max-h-full object-contain rounded-xl"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "studio", label: "סטודיו נקי", img: currentProduct.studio_crop_url },
                  { id: "crop", label: "חיתוך מדף", img: currentProduct.crop_url },
                  { id: "web", label: "קטלוג רשת", img: webImg || "" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={opt.id === "web" && !webImg}
                  onClick={() => setSelectedMode(opt.id)}
                  className={`p-2 rounded-xl border text-center transition ${
                    selectedMode === opt.id
                      ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20"
                      : "border-slate-200 hover:border-slate-300"
                  } ${opt.id === "web" && !webImg ? "opacity-40 cursor-not-allowed" : ""}`}
                >
                  <div className="h-14 rounded-lg bg-white overflow-hidden mb-1 flex items-center justify-center">
                    {opt.img ? (
                      <img src={opt.img} alt={opt.label} className="max-h-full object-contain" />
                    ) : (
                      <Globe className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700">{opt.label}</span>
                </button>
              ))}
            </div>

            {/* Live Web Search Enrichment Box */}
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                חיפוש מוצר ותמונות קטלוג ברשת
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleCustomEnrich()}
                  placeholder="לדוגמה: Nivea Men Cool Kick 150ml"
                  className="flex-1 text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  dir="auto"
                />
                <button
                  type="button"
                  onClick={handleCustomEnrich}
                  disabled={enriching}
                  className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-60 flex items-center gap-1 transition"
                >
                  {enriching ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  חפש
                </button>
              </div>

              {currentProduct.web_image_candidates.length > 0 && (
                <div>
                  <div className="text-[11px] text-slate-500 mb-1.5">
                    בחר תמונת קטלוג מהרשת:
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {currentProduct.web_image_candidates.map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setWebImg(url);
                          setSelectedMode("web");
                        }}
                        className={`aspect-square rounded-lg border bg-white p-1 overflow-hidden transition ${
                          webImg === url && selectedMode === "web"
                            ? "border-emerald-500 ring-2 ring-emerald-500/30"
                            : "border-slate-200 hover:border-indigo-400"
                        }`}
                      >
                        <img
                          src={url}
                          alt={`candidate-${idx}`}
                          className="w-full h-full object-contain"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {currentProduct.web_matches.length > 0 && (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1">
                  {currentProduct.web_matches.map((m, idx) => (
                    <a
                      key={idx}
                      href={m.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block p-2 rounded-xl bg-white border border-slate-200/80 hover:border-indigo-300 transition"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-indigo-700 truncate">
                          {m.title}
                        </span>
                        <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                      </div>
                      {m.snippet && (
                        <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{m.snippet}</p>
                      )}
                    </a>
                  ))}
                </div>
              )}
            </div>

            {(currentProduct.ocr_raw_text || currentProduct.price_tag_text) && (
              <div className="text-[11px] bg-amber-50/70 border border-amber-200/70 rounded-xl p-2.5 text-amber-900 space-y-1">
                {currentProduct.ocr_raw_text && (
                  <div>
                    <span className="font-bold">OCR מוצר: </span>
                    <span dir="auto">{currentProduct.ocr_raw_text}</span>
                  </div>
                )}
                {currentProduct.price_tag_text && (
                  <div>
                    <span className="font-bold">OCR תווית מחיר: </span>
                    <span dir="auto">{currentProduct.price_tag_text}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right column: Form fields */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">שם המוצר</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  dir="auto"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">מותג</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  dir="auto"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">וריאציה / גודל</label>
                <input
                  type="text"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                  placeholder="לדוגמה: 150ml / Cool Kick"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  dir="auto"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">קטגוריה</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">כמות יחידות במדף</label>
                <input
                  type="number"
                  min={1}
                  value={facingCount}
                  onChange={(e) => setFacingCount(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  מחיר מדף ({currentProduct.shelf_currency})
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={shelfPrice}
                  onChange={(e) => setShelfPrice(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-700 mb-1">
                  מחיר מכירה בחנות ({currentProduct.sell_currency})
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={sellPrice}
                  onChange={(e) => setSellPrice(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.productProfileTitle} (Description)
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.highlightsTitle} (1 per line)
                </label>
                <textarea
                  rows={3}
                  value={highlightsText}
                  onChange={(e) => setHighlightsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.howToUseTitle}
                  </label>
                  <input
                    type="text"
                    value={howToUse}
                    onChange={(e) => setHowToUse(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.specsTitle}
                  </label>
                  <input
                    type="text"
                    value={specs}
                    onChange={(e) => setSpecs(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  טקסט שיווקי לשיתוף בטיקטוק / אינסטגרם / וואטסאפ
                </label>
                <button
                  type="button"
                  onClick={copyCaption}
                  className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "הועתק!" : "העתק פוסט"}
                </button>
              </div>
              <textarea
                rows={4}
                value={socialCaption}
                onChange={(e) => setSocialCaption(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            ביטול
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 flex items-center gap-1.5 shadow-sm transition"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            שמור שינויים
          </button>
        </div>
      </div>
    </div>
  );
};
