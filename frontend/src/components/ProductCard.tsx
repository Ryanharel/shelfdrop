import React from "react";
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Search,
  Sparkles,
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
  onTogglePublish: (product: ProductItem) => void;
  onDelete: (product: ProductItem) => void;
  onOpenSharePage: (product: ProductItem) => void;
}

const CARD_COPY = {
  en: {
    verifiedWeb: "Web Packshot",
    onlineAvg: "Online avg",
    aiStudioTip: "Generate AI clean white studio photo",
  },
  th: {
    verifiedWeb: "ภาพจริงจากเว็บ",
    onlineAvg: "ราคาตลาดออนไลน์",
    aiStudioTip: "สร้างภาพสตูดิโอพื้นหลังขาวด้วย AI",
  },
  he: {
    verifiedWeb: "תמונת קטלוג מהרשת",
    onlineAvg: "ממוצע ברשת",
    aiStudioTip: "צור תמונת סטודיו על רקע לבן נקי (AI)",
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
  onTogglePublish,
  onDelete,
  onOpenSharePage,
}) => {
  const { lang, t } = useI18n();
  const c = CARD_COPY[lang];
  const activeImg = getActiveProductImage(product);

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
      <div className="relative aspect-square bg-slate-100 overflow-hidden">
        <img
          src={activeImg}
          alt={product.title}
          onClick={() => onEdit(product)}
          className="w-full h-full object-contain cursor-pointer transition-transform duration-200 group-hover:scale-[1.03] bg-white"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = product.studio_crop_url;
          }}
        />

        <div className="absolute top-2.5 start-2.5 flex flex-wrap items-center gap-1">
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-900/80 text-white backdrop-blur-sm">
            #{index + 1}
          </span>
          {product.facing_count > 1 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500 text-white shadow-sm flex items-center gap-0.5">
              <Layers className="w-3 h-3" />×{product.facing_count}
            </span>
          )}
          {product.selected_image_mode === "web" && product.web_image_url && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600/90 text-white shadow-sm flex items-center gap-0.5">
              <Globe className="w-2.5 h-2.5" />
              {c.verifiedWeb}
            </span>
          )}
        </div>

        <div className="absolute top-2.5 end-2.5">
          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/90 text-slate-700 border border-slate-200/80 shadow-sm">
            {t.rowLabel} {product.shelf_row}
          </span>
        </div>

        <div className="absolute bottom-2 inset-x-2 flex items-center justify-center gap-1 bg-slate-900/75 backdrop-blur-md rounded-xl p-1">
          <button
            type="button"
            onClick={() => onSwitchImageMode(product, "studio")}
            className={`flex-1 text-[11px] py-1 px-1.5 rounded-lg font-medium transition flex items-center justify-center gap-1 ${
              product.selected_image_mode === "studio"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-200 hover:text-white"
            }`}
          >
            <Sparkles className="w-3 h-3" />
            {t.studioImg}
          </button>
          <button
            type="button"
            onClick={() => onSwitchImageMode(product, "crop")}
            className={`flex-1 text-[11px] py-1 px-1.5 rounded-lg font-medium transition flex items-center justify-center gap-1 ${
              product.selected_image_mode === "crop"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-200 hover:text-white"
            }`}
          >
            <ImageIcon className="w-3 h-3" />
            {t.shelfImg}
          </button>
          <button
            type="button"
            disabled={!product.web_image_url}
            onClick={() => onSwitchImageMode(product, "web")}
            className={`flex-1 text-[11px] py-1 px-1.5 rounded-lg font-medium transition flex items-center justify-center gap-1 ${
              product.selected_image_mode === "web"
                ? "bg-emerald-500 text-white shadow-sm"
                : product.web_image_url
                ? "text-slate-200 hover:text-white"
                : "text-slate-500 cursor-not-allowed"
            }`}
          >
            <Globe className="w-3 h-3" />
            {t.webImg}
          </button>
        </div>
      </div>

      <div className="p-3.5 flex-1 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mb-0.5">
              <span className="font-semibold text-indigo-600 truncate">
                {product.brand || t.noBrandLbl}
              </span>
              <span>•</span>
              <span className="truncate">{product.category}</span>
            </div>
            <h3
              onClick={() => onEdit(product)}
              className="font-bold text-sm text-slate-900 line-clamp-2 cursor-pointer hover:text-indigo-600 transition leading-snug"
            >
              {product.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onTogglePublish(product)}
            className={`shrink-0 p-1 rounded-lg transition ${
              product.published
                ? "text-emerald-600 bg-emerald-50 hover:bg-emerald-100"
                : "text-slate-400 bg-slate-100 hover:bg-slate-200"
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
          </button>
        </div>

        {(product.short_summary || product.description) && (
          <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
            {product.short_summary || product.description}
          </p>
        )}

        {product.highlights && product.highlights.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {product.highlights.slice(0, 2).map((h, i) => (
              <span
                key={i}
                className="text-[10px] px-2 py-0.5 rounded-md bg-indigo-50/70 text-indigo-700 font-medium line-clamp-1 max-w-full"
              >
                ✓ {h}
              </span>
            ))}
          </div>
        )}

        <div className="bg-slate-50 rounded-xl px-3 py-2 mt-auto space-y-1.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-400">{t.shelfPriceLbl}</div>
              <div className="text-xs font-semibold text-slate-600">
                {formatMoney(product.shelf_price, product.shelf_currency)}
              </div>
            </div>
            <div className="text-end">
              <div className="text-[10px] text-emerald-600 font-medium">{t.sellPriceLbl}</div>
              <div className="text-base font-extrabold text-slate-900">
                {formatMoney(product.sell_price, product.sell_currency)}
              </div>
            </div>
          </div>

          {product.market_price != null && product.market_price > 0 && (
            <div className="pt-1.5 border-t border-slate-200/70 flex items-center justify-between text-[10px]">
              <span className="text-indigo-700 font-bold flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                {c.onlineAvg}: {formatMoney(product.market_price, product.market_currency || "USD")}
              </span>
              {product.market_source && (
                <span className="text-slate-400 truncate max-w-[115px]">{product.market_source}</span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onEnrich(product)}
            disabled={isEnriching}
            className={`flex-1 text-xs font-medium py-1.5 px-2 rounded-lg border transition flex items-center justify-center gap-1 ${
              product.enriched
                ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                : "bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100"
            }`}
          >
            {isEnriching ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            <span>{product.enriched ? t.enrichedBtn : t.searchWebBtn}</span>
          </button>

          {onGenerateStudio && (
            <button
              type="button"
              disabled={isGeneratingStudio}
              onClick={() => onGenerateStudio(product)}
              title={c.aiStudioTip}
              className="p-1.5 rounded-lg border border-fuchsia-200 bg-fuchsia-50/70 text-fuchsia-700 hover:bg-fuchsia-100 transition disabled:opacity-60"
            >
              {isGeneratingStudio ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onEdit(product)}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onOpenSharePage(product)}
            className="p-1.5 rounded-lg border border-slate-200 text-indigo-600 hover:bg-indigo-50 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onDelete(product)}
            className="p-1.5 rounded-lg border border-slate-200 text-rose-500 hover:bg-rose-50 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
