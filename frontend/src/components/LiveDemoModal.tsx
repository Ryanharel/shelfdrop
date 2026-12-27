import React, { useState } from "react";
import { Camera, FileSpreadsheet, LayoutGrid, X } from "lucide-react";
import { useI18n, type Lang } from "../i18n";

interface Props {
  onClose: () => void;
  onStartAuth: () => void;
}

const DEMO_ITEMS = [
  {
    sku: "7EL-5.07-122726-A1-001",
    brand: "Nivea Men",
    title: "Cool Kick Anti-Perspirant Spray 150ml",
    category: "Personal Care",
    shelfThb: 169,
    costUsd: 5.07,
    photos: 5,
  },
  {
    sku: "7EL-3.15-122726-A1-002",
    brand: "Schwarzkopf Taft",
    title: "Power Hold Hair Spray 250ml",
    category: "Hair Styling",
    shelfThb: 105,
    costUsd: 3.15,
    photos: 4,
  },
  {
    sku: "7EL-2.97-122726-A1-003",
    brand: "Axe",
    title: "Blue Lavender Premium Body Spray 135ml",
    category: "Personal Care",
    shelfThb: 99,
    costUsd: 2.97,
    photos: 6,
  },
  {
    sku: "7EL-2.67-122726-A1-004",
    brand: "Gatsby",
    title: "Styling Wax Mat & Hard Red 75g",
    category: "Hair Styling",
    shelfThb: 89,
    costUsd: 2.67,
    photos: 4,
  },
];

const COPY: Record<
  Lang,
  {
    title: string;
    margin: string;
    liveNum: string;
    cardsTab: string;
    csvTab: string;
    cost: string;
    sell: string;
    profit: string;
    cta: string;
  }
> = {
  en: {
    title: "Interactive Shelf Demo",
    margin: "Bulk margin",
    liveNum: "Number titles (#1, #2...)",
    cardsTab: "Catalog Cards",
    csvTab: "CSV Preview",
    cost: "Cost",
    sell: "Sell",
    profit: "Net profit",
    cta: "Scan your own shelf (15 free credits)",
  },
  th: {
    title: "ตัวอย่างแคตตาล็อกจากการสแกนจริง",
    margin: "ปรับกำไรทั้งหมด",
    liveNum: "ใส่เลขหน้าชื่อ (#1, #2...)",
    cardsTab: "การ์ดสินค้า",
    csvTab: "ตัวอย่างไฟล์ CSV",
    cost: "ต้นทุน",
    sell: "ราคาขาย",
    profit: "กำไรสุทธิ",
    cta: "ลองสแกนชั้นวางของคุณ (ฟรี 15 เครดิต)",
  },
  he: {
    title: "הדגמה חיה של קטלוג מסריקת מדף",
    margin: "אחוז רווח גלובלי",
    liveNum: "מספור לשידור חי (#1, #2...)",
    cardsTab: "כרטיסי מוצר",
    csvTab: "תצוגת קובץ CSV",
    cost: "עלות",
    sell: "מחיר מכירה",
    profit: "רווח נקי",
    cta: "סרוק מדף משלך (15 קרדיטים חינם)",
  },
};

export const LiveDemoModal: React.FC<Props> = ({ onClose, onStartAuth }) => {
  const { lang } = useI18n();
  const c = COPY[lang];
  const [margin, setMargin] = useState(35);
  const [numberTitles, setNumberTitles] = useState(true);
  const [mode, setMode] = useState<"cards" | "csv">("cards");

  const calc = (costUsd: number, shelfThb: number) => {
    if (lang === "th") {
      const sell = Math.round(shelfThb * (1 + margin / 100));
      return {
        costStr: `฿${shelfThb}`,
        sellStr: `฿${sell}`,
        profitStr: `+฿${sell - shelfThb}`,
      };
    }
    const sell = Math.max(0.99, Math.ceil(costUsd * (1 + margin / 100) * 10) / 10);
    return {
      costStr: `$${costUsd.toFixed(2)}`,
      sellStr: `$${sell.toFixed(2)}`,
      profitStr: `+$${(sell - costUsd).toFixed(2)}`,
    };
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111315]/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-[#FAF9F6] rounded-[16px] border border-[#111315]/15 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-white border-b border-[#111315]/10 flex items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-semibold text-[#111315]">{c.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close demo"
            className="p-2 rounded-[8px] text-[#4B525A] hover:bg-[#F3F2EE]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-[12px] border border-[#111315]/10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[#4B525A]">{c.margin}</span>
              {[0, 20, 35, 50].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setMargin(pct)}
                  className={`px-3 py-1.5 rounded-[8px] text-xs font-mono-num font-medium border transition-colors ${
                    margin === pct
                      ? "bg-[#111315] border-[#111315] text-white"
                      : "bg-[#FAF9F6] border-[#111315]/15 text-[#111315]"
                  }`}
                >
                  {pct > 0 ? `+${pct}%` : "0%"}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-[#111315] cursor-pointer">
              <input
                type="checkbox"
                checked={numberTitles}
                onChange={(e) => setNumberTitles(e.target.checked)}
                className="accent-[#C93D1D]"
              />
              <span>{c.liveNum}</span>
            </label>

            <div className="inline-flex bg-[#F3F2EE] p-1 rounded-[8px]">
              <button
                type="button"
                onClick={() => setMode("cards")}
                className={`px-3 py-1 rounded-[6px] text-xs font-medium flex items-center gap-1.5 ${
                  mode === "cards" ? "bg-white text-[#111315]" : "text-[#4B525A]"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                {c.cardsTab}
              </button>
              <button
                type="button"
                onClick={() => setMode("csv")}
                className={`px-3 py-1 rounded-[6px] text-xs font-medium flex items-center gap-1.5 ${
                  mode === "csv" ? "bg-white text-[#111315]" : "text-[#4B525A]"
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                {c.csvTab}
              </button>
            </div>
          </div>

          {mode === "cards" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {DEMO_ITEMS.map((item, idx) => {
                const p = calc(item.costUsd, item.shelfThb);
                const title = numberTitles ? `#${idx + 1} ${item.brand} ${item.title}` : `${item.brand} ${item.title}`;
                return (
                  <div
                    key={item.sku}
                    className="bg-white rounded-[12px] border border-[#111315]/10 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[#78808A]">
                      <span>{item.category}</span>
                      <span className="font-mono-num">{item.sku}</span>
                    </div>
                    <div className="text-sm font-semibold text-[#111315]">{title}</div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#111315]/10 text-xs">
                      <div>
                        <div className="text-[#78808A]">{c.cost}</div>
                        <div className="font-mono-num font-semibold text-[#111315]">{p.costStr}</div>
                      </div>
                      <div>
                        <div className="text-[#78808A]">{c.sell}</div>
                        <div className="font-mono-num font-semibold text-[#111315]">{p.sellStr}</div>
                      </div>
                      <div>
                        <div className="text-[#78808A]">{c.profit}</div>
                        <div className="font-mono-num font-semibold text-[#15803D]">{p.profitStr}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-[12px] border border-[#111315]/10 overflow-x-auto">
              <table className="w-full text-xs text-start border-collapse" dir="ltr">
                <thead>
                  <tr className="bg-[#F3F2EE] border-b border-[#111315]/10 text-[#111315]">
                    <th className="p-2.5 text-left font-semibold">SKU</th>
                    <th className="p-2.5 text-left font-semibold">Title</th>
                    <th className="p-2.5 text-left font-semibold">Category</th>
                    <th className="p-2.5 text-left font-semibold">Cost</th>
                    <th className="p-2.5 text-left font-semibold">Price</th>
                    <th className="p-2.5 text-left font-semibold">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {DEMO_ITEMS.map((item, idx) => {
                    const p = calc(item.costUsd, item.shelfThb);
                    const title = numberTitles ? `#${idx + 1} ${item.brand} ${item.title}` : `${item.brand} ${item.title}`;
                    return (
                      <tr key={item.sku} className="border-b border-[#111315]/10 last:border-0">
                        <td className="p-2.5 font-mono-num text-[#4B525A]">{item.sku}</td>
                        <td className="p-2.5 font-medium text-[#111315]">{title}</td>
                        <td className="p-2.5 text-[#4B525A]">{item.category}</td>
                        <td className="p-2.5 font-mono-num">{p.costStr}</td>
                        <td className="p-2.5 font-mono-num font-semibold">{p.sellStr}</td>
                        <td className="p-2.5 font-mono-num font-semibold text-[#15803D]">{p.profitStr}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-5 py-4 bg-white border-t border-[#111315]/10 flex items-center justify-end">
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartAuth();
            }}
            className="min-h-[44px] px-5 rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white text-sm font-medium flex items-center gap-2 transition-colors"
          >
            <Camera className="w-4 h-4" strokeWidth={1.75} />
            {c.cta}
          </button>
        </div>
      </div>
    </div>
  );
};
