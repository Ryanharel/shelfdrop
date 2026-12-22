import React, { useState } from "react";
import { AlertCircle, Eye, EyeOff, Layers, ShieldCheck, Trash2 } from "lucide-react";
import { useI18n } from "../i18n";
import type { ProductItem, ScanRecord, UnidentifiedBox } from "../types";

interface Props {
  scan: ScanRecord;
  products: ProductItem[];
  hoveredProductId: string | null;
  selectedProductId: string | null;
  onHoverProduct: (id: string | null) => void;
  onSelectProduct: (product: ProductItem) => void;
  onDeleteSourcePhoto?: () => void;
}

const ROW_COLORS = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
  "#8b5cf6",
];

export const ShelfOverlay: React.FC<Props> = ({
  scan,
  products,
  hoveredProductId,
  selectedProductId,
  onHoverProduct,
  onSelectProduct,
  onDeleteSourcePhoto,
}) => {
  const { t, lang } = useI18n();
  const [showBoxes, setShowBoxes] = useState(true);
  const [showAllFacings, setShowAllFacings] = useState(true);
  const [hoveredUnidentified, setHoveredUnidentified] = useState<UnidentifiedBox | null>(null);

  const unidentifiedList = scan.unidentified_boxes || [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-4 h-4 text-indigo-600 shrink-0" />
          <span className="font-semibold text-xs sm:text-sm text-slate-800 truncate">
            {t.shelfMapLabel} ({scan.products.length} {t.productsUnit}
            {unidentifiedList.length > 0
              ? ` • ${unidentifiedList.length} ${t.unidentifiedLabel}`
              : ""}
            )
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowAllFacings((v) => !v)}
            className={`text-xs px-2.5 py-1 rounded-lg border transition ${
              showAllFacings
                ? "bg-indigo-50 border-indigo-200 text-indigo-700 font-medium"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.toggleDuplicates}
          </button>
          <button
            type="button"
            onClick={() => setShowBoxes((v) => !v)}
            className="text-xs px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center gap-1 transition"
          >
            {showBoxes ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{showBoxes ? t.toggleBoxes : t.toggleOriginal}</span>
          </button>
          {scan.image_url && onDeleteSourcePhoto && (
            <button
              type="button"
              onClick={onDeleteSourcePhoto}
              className="text-xs px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center gap-1 transition"
              title={
                lang === "he"
                  ? "מחק את תמונת המקור מהשרת (כל המוצרים שזוהו נשמרים)"
                  : lang === "th"
                  ? "ลบภาพชั้นวางต้นฉบับออกจากเซิร์ฟเวอร์ (สินค้าที่แยกไว้ยังอยู่ครบ)"
                  : "Delete original shelf photo from server (keeps all extracted products)"
              }
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {!scan.image_url ? (
        <div className="p-8 text-center bg-slate-50 space-y-2">
          <ShieldCheck className="w-8 h-8 text-emerald-600 mx-auto" />
          <div className="text-sm font-bold text-slate-800">
            {lang === "he"
              ? "תמונת המדף המקורית נמחקה"
              : lang === "th"
              ? "ลบภาพชั้นวางต้นฉบับแล้ว"
              : "Original Shelf Photo Deleted"}
          </div>
          <p className="text-xs text-slate-500 max-w-xs mx-auto">
            {lang === "he"
              ? `תמונת המקור הוסרה לצמיתות לצורך פרטיות. כל ${scan.products.length} המוצרים, תמונות הרשת והמחירים נשמרו.`
              : lang === "th"
              ? `ลบภาพต้นฉบับเพื่อความเป็นส่วนตัวแล้ว สินค้าทั้งหมด ${scan.products.length} รายการ ภาพจากเว็บ และราคาทั้งหมดยังคงปลอดภัย`
              : `The source shelf photo was permanently removed from the server for privacy. All ${scan.products.length} extracted products, web catalog photos, and pricing remain safe.`}
          </p>
        </div>
      ) : (
      <div className="relative bg-slate-900 select-none">
        <img
          src={scan.image_url}
          alt={scan.filename}
          className="w-full h-auto block"
          draggable={false}
        />

        {showBoxes && (
          <svg
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
          >
            {/* Unidentified / blurry items — excluded from catalog, hoverable for explanation */}
            {unidentifiedList.map((u) => {
              const b = u.bbox;
              const x = b.nx1 * 1000;
              const y = b.ny1 * 1000;
              const w = Math.max(4, (b.nx2 - b.nx1) * 1000);
              const h = Math.max(4, (b.ny2 - b.ny1) * 1000);
              const isHover = hoveredUnidentified?.id === u.id;
              return (
                <g
                  key={u.id}
                  className="cursor-help"
                  onMouseEnter={() => {
                    onHoverProduct(null);
                    setHoveredUnidentified(u);
                  }}
                  onMouseLeave={() => setHoveredUnidentified(null)}
                >
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    fill={isHover ? "#f43f5e" : "#0f172a"}
                    fillOpacity={isHover ? 0.32 : 0.16}
                    stroke={isHover ? "#fb7185" : "#94a3b8"}
                    strokeWidth={isHover ? 3 : 1.5}
                    strokeDasharray="6 5"
                    rx={4}
                  />
                  <rect
                    x={x}
                    y={Math.max(0, y - 18)}
                    width={22}
                    height={18}
                    rx={4}
                    fill={isHover ? "#e11d48" : "#475569"}
                    fillOpacity={0.85}
                  />
                  <text
                    x={x + 11}
                    y={Math.max(13, y - 5)}
                    fill="#ffffff"
                    fontSize="12"
                    fontWeight="700"
                    textAnchor="middle"
                  >
                    ?
                  </text>
                </g>
              );
            })}

            {/* Identified sellable catalog products */}
            {products.map((product, idx) => {
              const isHighlighted =
                hoveredProductId === product.id || selectedProductId === product.id;
              const isDimmed =
                (Boolean(hoveredProductId || selectedProductId) && !isHighlighted) ||
                Boolean(hoveredUnidentified);
              const color = ROW_COLORS[(product.shelf_row - 1) % ROW_COLORS.length];
              const boxes =
                showAllFacings && product.all_bboxes.length > 0
                  ? product.all_bboxes
                  : [product.bbox];

              return (
                <g
                  key={product.id}
                  className="cursor-pointer transition-opacity duration-150"
                  style={{ opacity: isDimmed ? 0.25 : 1 }}
                  onMouseEnter={() => {
                    setHoveredUnidentified(null);
                    onHoverProduct(product.id);
                  }}
                  onMouseLeave={() => onHoverProduct(null)}
                  onClick={() => onSelectProduct(product)}
                >
                  {boxes.map((b, bIdx) => {
                    const x = b.nx1 * 1000;
                    const y = b.ny1 * 1000;
                    const w = Math.max(4, (b.nx2 - b.nx1) * 1000);
                    const h = Math.max(4, (b.ny2 - b.ny1) * 1000);
                    const isPrimary = bIdx === 0;
                    return (
                      <g key={bIdx}>
                        <rect
                          x={x}
                          y={y}
                          width={w}
                          height={h}
                          fill={isHighlighted ? color : "transparent"}
                          fillOpacity={isHighlighted ? 0.24 : 0}
                          stroke={isHighlighted ? "#ffffff" : color}
                          strokeWidth={isHighlighted ? 5 : isPrimary ? 2.5 : 1.5}
                          strokeDasharray={isPrimary ? undefined : "6 4"}
                          rx={4}
                        />
                        {isHighlighted && (
                          <rect
                            x={x}
                            y={y}
                            width={w}
                            height={h}
                            fill="none"
                            stroke={color}
                            strokeWidth={2.5}
                            rx={4}
                          />
                        )}
                        {isPrimary && (
                          <g>
                            <rect
                              x={x}
                              y={Math.max(0, y - 22)}
                              width={34}
                              height={22}
                              rx={4}
                              fill={color}
                            />
                            <text
                              x={x + 17}
                              y={Math.max(15, y - 7)}
                              fill="#ffffff"
                              fontSize="13"
                              fontWeight="700"
                              textAnchor="middle"
                            >
                              #{idx + 1}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        )}

        {/* Floating Tooltip when hovering an unidentified/blurry shelf item */}
        {hoveredUnidentified && (
          <div
            className="pointer-events-none absolute z-20 px-3 py-2 rounded-xl bg-slate-950/95 border border-rose-400/60 text-white text-xs font-semibold shadow-xl flex items-center gap-2 max-w-[85%] backdrop-blur-md"
            style={{
              left: `${Math.min(72, Math.max(4, hoveredUnidentified.bbox.nx1 * 100))}%`,
              top: `${Math.max(3, hoveredUnidentified.bbox.ny1 * 100 - 9)}%`,
            }}
          >
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{t.unidentifiedTooltip}</span>
          </div>
        )}
      </div>
      )}

      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>{t.shelfMapFooter}</span>
        <span className="font-mono text-[11px] text-slate-400">{scan.detection_engine}</span>
      </div>
    </div>
  );
};
