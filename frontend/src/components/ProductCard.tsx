import React from "react";
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Globe,
  Layers,
  Loader2,
  Search,
  Trash2,
  TrendingUp,
  Wand2,
} from "lucide-react";
import { formatMoney, getActiveProductImage } from "../api";
import { useI18n } from "../i18n";
import type { ImageMode, ProductItem } from "../types";

interface Props {
  product: ProductItem;
  index: number;
  isHighlighted: boolean;
  isEnriching: boolean;
  isGeneratingStudio?: boolean;
  onHover: (id: string | null) => void;
  onEdit: (product: ProductItem) => void;
  onEnrich: (product: ProductItem) => void;
  onGenerateStudio?: (product: ProductItem) => void;
  onSwitchImageMode: (product: ProductItem, mode: ImageMode) => void;
  onSelectWebImage?: (product: ProductItem, url: string) => void;
  onTogglePublish: (product: ProductItem) => void;
  onDelete: (product: ProductItem) => void;
  onOpenSharePage: (product: ProductItem) => void;
}

const CARD_COPY = {
  en: {
    verifiedWeb: "Official Web Photo",
    studioBadge: "Studio Photo",
    onlineAvg: "Online avg",
    photosCount: (n: number) => `${n} web photos`,
    editBtn: "Edit & Photos",
    previewBtn: "Preview",
    refreshWebTip: "Find official web photos & specs",
    aiStudioTip: "Generate clean white studio photo",
    activeLbl: "Active",
    hiddenLbl: "Hidden",
  },
  th: {
    verifiedWeb: "ภาพสินค้าทางการจากเว็บ",
    studioBadge: "ภาพสตูดิโอ",
    onlineAvg: "ราคาตลาดออนไลน์",
    photosCount: (n: number) => `${n} ภาพจากเว็บ`,
    editBtn: "แก้ไข & รูปภาพ",
    previewBtn: "ดูหน้าสินค้า",
    refreshWebTip: "ค้นหาภาพและรายละเอียดจากเว็บอีกครั้ง",
    aiStudioTip: "สร้างภาพสตูดิโอพื้นหลังขาว",
    activeLbl: "เปิดขาย",
    hiddenLbl: "ซ่อนอยู่",
  },
  he: {
    verifiedWeb: "תמונה רשמית מהרשת",
    studioBadge: "תמונת סטודיו",
    onlineAvg: "ממוצע ברשת",
    photosCount: (n: number) => `${n} תמונות מהרשת`,
    editBtn: "עריכה ותמונות",
    previewBtn: "תצוגה ושיתוף",
    refreshWebTip: "חפש מחדש תמונות ותיאור מהרשת",
    aiStudioTip: "צור תמונת סטודיו על רקע לבן נקי",
    activeLbl: "פעיל",
    hiddenLbl: "מוסתר",
  },
} as const;

export const ProductCard: React.FC<Props> = ({
  product,
  index,
  isHighlighted,
  isEnriching,
  isGeneratingStudio = false,
  onHover,
  onEdit,
  onEnrich,
  onGenerateStudio,
  onSwitchImageMode,
  onSelectWebImage,
  onTogglePublish,
  onDelete,
  onOpenSharePage,
}) => {
  const { lang, t } = useI18n();
  const c = CARD_COPY[lang];
  const activeImg = getActiveProductImage(product);

  // Collect official web gallery photos + studio fallback for clean thumbnail switcher below image
  const webPhotos = Array.from(
    new Set([product.web_image_url, ...(product.web_image_candidates || [])].filter(Boolean) as string[])
  ).slice(0, 5);

  return (
    <div
      onMouseEnter={() => onHover(product.id)}
      onMouseLeave={() => onHover(null)}
      className={`group bg-white rounded-2xl border transition-all duration-150 flex flex-col overflow-hidden ${
        isHighlighted
          ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-md -translate-y-0.5"
          : "border-slate-200 hover:border-slate-300 shadow-sm"
      } ${!product.published ? "opacity-60" : ""}`}
    >
      {/* Clean, unobstructed editorial product photo */}
      <div className="relative aspect-square bg-white p-3 overflow-hidden border-b border-slate-100">
        <img
          src={activeImg}
          alt={product.title}
          onClick={() => onEdit(product)}
          className="w-full h-full object-contain cursor-pointer transition-transform duration-200 group-hover:scale-[1.03]"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = product.studio_crop_url;
          }}
        />

        <div className="absolute top-2.5 start-2.5 flex flex-wrap items-center gap-1.5">
          {product.selected_image_mode === "web" && product.web_image_url ? (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-600 text-white shadow-sm flex items-center gap-1">
              <Globe className="w-3 h-3" />
              {product.enrichment_source?.includes("Google Lens")
                ? lang === "he"
                  ? "זיהוי Google Lens"
                  : lang === "th"
                  ? "ภาพจาก Google Lens"
                  : "Google Lens Match"
                : c.verifiedWeb}
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-900/80 text-white backdrop-blur-sm">
              #{index + 1} · {c.studioBadge}
            </span>
          )}
          {product.facing_count > 1 && (
            <span className="px-2 py-1 rounded-full text-[11px] font-bold bg-amber-500 text-white shadow-sm flex items-center gap-0.5">
              <Layers className="w-3 h-3" />×{product.facing_count}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onTogglePublish(product)}
          className={`absolute top-2.5 end-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 border shadow-sm transition ${
            product.published
              ? "bg-white/95 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              : "bg-slate-100 border-slate-200 text-slate-500"
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{product.published ? c.activeLbl : c.hiddenLbl}</span>
        </button>
      </div>

      {/* Clickable Multi-Photo Strip (all official web photos + studio shot) */}
      <div className="px-3 pt-2.5 pb-1 flex items-center gap-1.5 overflow-x-auto bg-slate-50/60 border-b border-slate-100">
        {webPhotos.map((url, idx) => {
          const isCurrent = product.selected_image_mode === "web" && product.web_image_url === url;
          return (
            <button
              key={`web-${idx}`}
              type="button"
              onClick={() => {
                if (onSelectWebImage) {
                  onSelectWebImage(product, url);
                } else {
                  onSwitchImageMode(product, "web");
                }
              }}
              className={`w-11 h-11 rounded-lg border-2 bg-white p-0.5 shrink-0 overflow-hidden transition ${
                isCurrent ? "border-emerald-500 ring-2 ring-emerald-500/20" : "border-slate-200 hover:border-indigo-300"
              }`}
              title={c.verifiedWeb}
            >
              <img src={url} alt="" className="w-full h-full object-contain" />
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onSwitchImageMode(product, "studio")}
          className={`w-11 h-11 rounded-lg border-2 bg-white p-0.5 shrink-0 overflow-hidden transition ${
            product.selected_image_mode === "studio"
              ? "border-indigo-600 ring-2 ring-indigo-500/20"
              : "border-slate-200 hover:border-indigo-300"
          }`}
          title={t.studioImg}
        >
          <img src={product.studio_crop_url} alt="" className="w-full h-full object-contain" />
        </button>
        {webPhotos.length > 0 && (
          <span className="text-[10px] font-semibold text-slate-400 ms-auto ps-1 whitespace-nowrap">
            {c.photosCount(webPhotos.length)}
          </span>
        )}
      </div>

      {/* Clear Editorial Product Copy & Pricing */}
      <div className="p-4 flex-1 flex flex-col gap-2.5">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
            <span className="font-bold text-indigo-600 truncate">
              {product.brand || t.noBrandLbl}
            </span>
            <span>•</span>
            <span className="truncate">{product.category}</span>
          </div>
          <h3
            onClick={() => onEdit(product)}
            className="font-extrabold text-[15px] text-slate-900 line-clamp-2 cursor-pointer hover:text-indigo-600 transition leading-snug"
          >
            {product.title}
          </h3>
        </div>

        {(product.description || product.short_summary) && (
          <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
            {product.description || product.short_summary}
          </p>
        )}

        {product.highlights && product.highlights.length > 0 && (
          <ul className="space-y-1 text-[11px] text-slate-700">
            {product.highlights.slice(0, 2).map((h, i) => (
              <li key={i} className="flex items-start gap-1.5 line-clamp-1">
                <span className="text-emerald-600 font-bold shrink-0">✓</span>
                <span className="truncate">{h}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Clear Price Summary */}
        <div className="bg-slate-50 rounded-xl px-3.5 py-2.5 mt-auto space-y-1.5 border border-slate-100">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400">{t.shelfPriceLbl}</div>
              <div className="text-sm font-semibold text-slate-600">
                {formatMoney(product.shelf_price, product.shelf_currency)}
              </div>
            </div>
            <div className="text-end">
              <div className="text-[11px] text-emerald-600 font-semibold">{t.sellPriceLbl}</div>
              <div className="text-lg font-black text-slate-900">
                {formatMoney(product.sell_price, product.sell_currency)}
              </div>
            </div>
          </div>

          {product.market_price != null && product.market_price > 0 && (
            <div className="pt-1.5 border-t border-slate-200/70 flex items-center justify-between text-[11px]">
              <span className="text-indigo-700 font-bold flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" />
                {c.onlineAvg}: {formatMoney(product.market_price, product.market_currency || "USD")}
              </span>
              {product.market_source && (
                <span className="text-slate-400 truncate max-w-[120px]">{product.market_source}</span>
              )}
            </div>
          )}
        </div>

        {/* Large Touch-Friendly Action Buttons */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => onEdit(product)}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{c.editBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenSharePage(product)}
            className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition"
          >
            <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
            <span>{c.previewBtn}</span>
          </button>
        </div>

        {/* Clean secondary utilities row */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onEnrich(product)}
            disabled={isEnriching}
            title={c.refreshWebTip}
            className="min-h-[36px] flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
          >
            {isEnriching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5 text-indigo-600" />}
            <span>{product.enriched ? t.enrichedBtn : t.searchWebBtn}</span>
          </button>

          {onGenerateStudio && (
            <button
              type="button"
              disabled={isGeneratingStudio}
              onClick={() => onGenerateStudio(product)}
              title={c.aiStudioTip}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-fuchsia-50 hover:bg-fuchsia-100 text-fuchsia-700 text-[11px] font-semibold flex items-center gap-1 transition disabled:opacity-60"
            >
              {isGeneratingStudio ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              <span>AI BG</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onDelete(product)}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg hover:bg-rose-50 text-rose-500 transition"
            aria-label="Delete"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
