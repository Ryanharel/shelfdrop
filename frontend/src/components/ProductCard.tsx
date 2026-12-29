import React from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Globe,
  GripVertical,
  Layers,
  Loader2,
  Maximize2,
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
  isSelected?: boolean;
  isEnriching: boolean;
  isGeneratingStudio?: boolean;
  onHover: (id: string | null) => void;
  onToggleSelect?: (id: string) => void;
  onZoomImage?: (url: string, title: string) => void;
  onDragStartCard?: (id: string) => void;
  onDropCard?: (targetId: string) => void;
  onMoveOrder?: (id: string, dir: -1 | 1) => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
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
  isSelected = false,
  isEnriching,
  isGeneratingStudio = false,
  onHover,
  onToggleSelect,
  onZoomImage,
  onDragStartCard,
  onDropCard,
  onMoveOrder,
  canMoveUp = false,
  canMoveDown = false,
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

  // Collect official web gallery photos + seller-uploaded extra angles for clean thumbnail switcher below image
  const webPhotos = Array.from(
    new Set(
      [
        product.web_image_url,
        ...(product.extra_photo_urls || []),
        ...(product.web_image_candidates || []),
      ].filter(Boolean) as string[]
    )
  ).slice(0, 6);

  return (
    <div
      draggable={Boolean(onDragStartCard)}
      onDragStart={(e) => {
        if (!onDragStartCard) return;
        e.dataTransfer.effectAllowed = "move";
        onDragStartCard(product.id);
      }}
      onDragOver={(e) => {
        if (!onDropCard) return;
        e.preventDefault();
      }}
      onDrop={(e) => {
        if (!onDropCard) return;
        e.preventDefault();
        onDropCard(product.id);
      }}
      onMouseEnter={() => onHover(product.id)}
      onMouseLeave={() => onHover(null)}
      className={`group bg-white rounded-[14px] border transition-colors flex flex-col overflow-hidden ${
        isSelected
          ? "border-[#111315] ring-2 ring-[#111315]/20"
          : isHighlighted
          ? "border-[#C93D1D] ring-1 ring-[#C93D1D]/25"
          : "border-[#111315]/10 hover:border-[#111315]/25"
      } ${!product.published ? "opacity-55" : ""}`}
    >
      {/* Top Select / Queue Order / Drag Strip */}
      <div className="px-3 py-2 bg-[#FAF9F6] border-b border-[#111315]/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {onToggleSelect && (
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => onToggleSelect(product.id)}
              aria-label={`Select ${product.title}`}
              className="w-4 h-4 rounded accent-[#111315] cursor-pointer"
            />
          )}
          <span
            className={`inline-flex items-center gap-1 text-xs font-mono-num font-semibold text-[#111315] ${
              onDragStartCard ? "cursor-grab active:cursor-grabbing" : ""
            }`}
            title="Drag card to reorder"
          >
            {onDragStartCard && <GripVertical className="w-3.5 h-3.5 text-[#78808A]" />}
            #{index + 1}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {onMoveOrder && (
            <>
              <button
                type="button"
                disabled={!canMoveUp}
                onClick={() => onMoveOrder(product.id, -1)}
                aria-label="Move earlier"
                className="p-1 rounded-[6px] text-[#4B525A] hover:bg-[#F3F2EE] disabled:opacity-30"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canMoveDown}
                onClick={() => onMoveOrder(product.id, 1)}
                aria-label="Move later"
                className="p-1 rounded-[6px] text-[#4B525A] hover:bg-[#F3F2EE] disabled:opacity-30"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {onZoomImage && (
            <button
              type="button"
              onClick={() => onZoomImage(activeImg, product.title)}
              aria-label="Zoom photo"
              className="p-1 rounded-[6px] text-[#4B525A] hover:bg-[#F3F2EE]"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onTogglePublish(product)}
            className={`px-2 py-0.5 rounded-[7px] text-[11px] font-medium flex items-center gap-1 border transition-colors ${
              product.published
                ? "bg-white border-[#111315]/15 text-[#15803D] hover:bg-[#FAF9F6]"
                : "bg-[#F3F2EE] border-[#111315]/10 text-[#78808A]"
            }`}
          >
            <CheckCircle2 className="w-3 h-3" strokeWidth={1.75} />
            <span>{product.published ? c.activeLbl : c.hiddenLbl}</span>
          </button>
        </div>
      </div>

      {/* Clean, unobstructed editorial product photo */}
      <div className="relative aspect-square bg-white p-3 overflow-hidden border-b border-[#111315]/10">
        <img
          src={activeImg}
          alt={product.title}
          referrerPolicy="no-referrer"
          onClick={() => onEdit(product)}
          className="w-full h-full object-contain cursor-pointer"
          onError={(e) => {
            const el = e.currentTarget as HTMLImageElement;
            const tried = Number(el.dataset.fbIdx || "0");
            const nextCand = webPhotos.find((u, i) => i >= tried && u !== el.src);
            if (nextCand) {
              el.dataset.fbIdx = String(tried + 1);
              el.src = nextCand;
            } else if (el.src !== product.studio_crop_url) {
              el.src = product.studio_crop_url;
            }
          }}
        />

        <div className="absolute top-2.5 start-2.5 flex flex-wrap items-center gap-1.5">
          {product.selected_image_mode === "web" && product.web_image_url ? (
            <span className="px-2 py-1 rounded-[8px] text-[11px] font-medium bg-[#15803D] text-white flex items-center gap-1">
              <Globe className="w-3 h-3" strokeWidth={1.75} />
              {product.enrichment_source?.includes("Google Lens")
                ? "Google Lens"
                : c.verifiedWeb}
            </span>
          ) : (
            <span className="px-2 py-1 rounded-[8px] text-[11px] font-medium bg-[#111315]/85 text-white">
              {c.studioBadge}
            </span>
          )}
          {product.facing_count > 1 && (
            <span className="px-2 py-1 rounded-[8px] text-[11px] font-mono-num font-medium bg-[#F3F2EE] text-[#111315] border border-[#111315]/10 flex items-center gap-0.5">
              <Layers className="w-3 h-3" strokeWidth={1.75} />×{product.facing_count}
            </span>
          )}
        </div>
      </div>

      {/* Clickable Multi-Photo Strip (official web photos + studio shot) */}
      <div className="px-3 py-2 flex items-center gap-1.5 overflow-x-auto bg-[#FAF9F6] border-b border-[#111315]/10">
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
              className={`w-11 h-11 rounded-[8px] border bg-white p-0.5 shrink-0 overflow-hidden transition-colors ${
                isCurrent ? "border-[#111315] ring-1 ring-[#111315]" : "border-[#111315]/15 hover:border-[#111315]/40"
              }`}
              title={c.verifiedWeb}
            >
              <img src={url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-contain" />
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onSwitchImageMode(product, "studio")}
          className={`w-11 h-11 rounded-[8px] border bg-white p-0.5 shrink-0 overflow-hidden transition-colors ${
            product.selected_image_mode === "studio"
              ? "border-[#C93D1D] ring-1 ring-[#C93D1D]"
              : "border-[#111315]/15 hover:border-[#111315]/40"
          }`}
          title={t.studioImg}
        >
          <img src={product.studio_crop_url} alt="" className="w-full h-full object-contain" />
        </button>
        {webPhotos.length > 0 && (
          <span className="text-[11px] font-mono-num text-[#78808A] ms-auto ps-1 whitespace-nowrap">
            {c.photosCount(webPhotos.length)}
          </span>
        )}
      </div>

      {/* Clear Editorial Product Copy & Pricing */}
      <div className="p-4 flex-1 flex flex-col gap-2.5">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-[#78808A] mb-1">
            <span className="font-medium text-[#111315] truncate">
              {product.brand || t.noBrandLbl}
            </span>
            <span>·</span>
            <span className="truncate">{product.category}</span>
          </div>
          <h3
            onClick={() => onEdit(product)}
            className="font-semibold text-[15px] text-[#111315] line-clamp-2 cursor-pointer hover:text-[#C93D1D] transition-colors leading-snug"
          >
            {product.title}
          </h3>
        </div>

        {(product.description || product.short_summary) && (
          <p className="text-xs text-[#4B525A] line-clamp-3 leading-relaxed">
            {product.description || product.short_summary}
          </p>
        )}

        {product.highlights && product.highlights.length > 0 && (
          <ul className="space-y-1 text-[11px] text-[#4B525A]">
            {product.highlights.slice(0, 2).map((h, i) => (
              <li key={i} className="flex items-start gap-1.5 line-clamp-1">
                <span className="text-[#15803D] font-semibold shrink-0">✓</span>
                <span className="truncate">{h}</span>
              </li>
            ))}
          </ul>
        )}

        {((product.sizes && product.sizes.length > 0) || (product.colors && product.colors.length > 0)) && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {(product.sizes || []).slice(0, 6).map((sz) => (
              <span
                key={sz}
                className="px-1.5 py-0.5 rounded bg-[#F3F2EE] border border-[#111315]/10 text-[10px] font-mono-num text-[#111315]"
              >
                {sz}
              </span>
            ))}
            {(product.colors || []).slice(0, 3).map((clr) => (
              <span
                key={clr}
                className="px-1.5 py-0.5 rounded bg-white border border-[#111315]/15 text-[10px] text-[#4B525A]"
              >
                {clr}
              </span>
            ))}
          </div>
        )}

        {/* Signature Price-Tag Summary (tabular-nums) + SKU / Net Profit */}
        <div className="bg-[#FAF9F6] rounded-[10px] px-3.5 py-2.5 mt-auto space-y-1.5 border border-[#111315]/10">
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num text-[#78808A]">
            <span className="truncate">{product.sku}</span>
            {(product.source_store || product.bin_location) && (
              <span className="truncate text-[#4B525A]">
                {[product.source_store, product.bin_location ? `Bin ${product.bin_location}` : ""]
                  .filter(Boolean)
                  .join(" / ")}
              </span>
            )}
          </div>
          <div className="flex items-center justify-between font-mono-num">
            <div>
              <div className="text-[11px] font-sans text-[#78808A]">{t.shelfPriceLbl}</div>
              <div className="text-sm font-medium text-[#4B525A]">
                {formatMoney(product.shelf_price, product.shelf_currency)}
              </div>
            </div>
            <span className="text-xs text-[#78808A]">→</span>
            <div className="text-end">
              <div className="text-[11px] font-sans text-[#15803D] font-medium">{t.sellPriceLbl}</div>
              <div className="text-base font-semibold text-[#111315]">
                {formatMoney(product.sell_price, product.sell_currency)}
              </div>
            </div>
          </div>

          {product.cost_price != null && product.cost_price > 0 && product.sell_price > 0 && (
            <div className="pt-1 border-t border-[#111315]/10 flex items-center justify-between text-[11px] font-mono-num">
              <span className="text-[#78808A]">
                {lang === "he" ? "עלות" : lang === "th" ? "ต้นทุน" : "Cost"}:{" "}
                {formatMoney(product.cost_price, product.sell_currency)}
              </span>
              <span
                className={
                  product.sell_price - product.cost_price >= 0
                    ? "text-[#15803D] font-semibold"
                    : "text-[#B91C1C] font-semibold"
                }
              >
                {lang === "he" ? "רווח" : lang === "th" ? "กำไร" : "Profit"}{" "}
                {product.sell_price - product.cost_price >= 0 ? "+" : ""}
                {formatMoney(
                  Number((product.sell_price - product.cost_price).toFixed(2)),
                  product.sell_currency
                )}
              </span>
            </div>
          )}

          {product.market_price != null && product.market_price > 0 && (
            <div className="pt-1.5 border-t border-[#111315]/10 flex items-center justify-between text-[11px] font-mono-num">
              <span className="text-[#4B525A] font-medium flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-[#78808A]" strokeWidth={1.75} />
                {c.onlineAvg}: {formatMoney(product.market_price, product.market_currency || "USD")}
              </span>
              {product.market_source && (
                <span className="text-[#78808A] font-sans truncate max-w-[110px]">{product.market_source}</span>
              )}
            </div>
          )}
        </div>

        {/* Large Touch-Friendly Action Buttons */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => onEdit(product)}
            className="min-h-[42px] px-3 py-2 rounded-[10px] bg-[#111315] hover:bg-[#26292E] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{c.editBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenSharePage(product)}
            className="min-h-[42px] px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-[#111315] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#4B525A]" strokeWidth={1.75} />
            <span>{c.previewBtn}</span>
          </button>
        </div>

        {/* Quiet secondary utilities row */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#111315]/10">
          <button
            type="button"
            onClick={() => onEnrich(product)}
            disabled={isEnriching}
            title={c.refreshWebTip}
            className="min-h-[36px] flex-1 px-2.5 py-1.5 rounded-[8px] bg-[#F3F2EE] hover:bg-[#E8E6E0] text-[#111315] text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            {isEnriching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5 text-[#4B525A]" strokeWidth={1.75} />}
            <span>{product.enriched ? t.enrichedBtn : t.searchWebBtn}</span>
          </button>

          {onGenerateStudio && (
            <button
              type="button"
              disabled={isGeneratingStudio}
              onClick={() => onGenerateStudio(product)}
              title={c.aiStudioTip}
              className="min-h-[36px] px-2.5 py-1.5 rounded-[8px] bg-[#F3F2EE] hover:bg-[#E8E6E0] text-[#111315] text-[11px] font-medium flex items-center gap-1 transition-colors disabled:opacity-60"
            >
              {isGeneratingStudio ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5 text-[#4B525A]" strokeWidth={1.75} />}
              <span>Studio</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onDelete(product)}
            className="min-h-[36px] px-2.5 py-1.5 rounded-[8px] hover:bg-red-50 text-[#78808A] hover:text-[#B91C1C] transition-colors"
            aria-label="Delete"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
};
