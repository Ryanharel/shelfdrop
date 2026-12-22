import React, { useState } from "react";
import { Key, Loader2, Save, Sparkles, X } from "lucide-react";
import { api } from "../api";
import { useI18n, type Lang } from "../i18n";
import type { AppSettings } from "../types";

interface Props {
  settings: AppSettings;
  onClose: () => void;
  onSaved: (updated: AppSettings) => void;
}

const SET_COPY: Record<
  Lang,
  {
    title: string;
    aiBoxTitle: string;
    connected: string;
    activeDefault: string;
    aiBoxDesc: string;
    placeholderReplace: string;
    removeKey: string;
    modelLabel: string;
    storeName: string;
    shelfCur: string;
    sellCur: string;
    exRate: string;
    priceAdj: string;
    autoEnrich: string;
    dedup: string;
    cancel: string;
    save: string;
  }
> = {
  en: {
    title: "Store & AI Settings",
    aiBoxTitle: "Gemini Vision AI Engine",
    connected: "Active",
    activeDefault: "Built-in Active",
    aiBoxDesc:
      "ShelfDrop AI already includes Vision AI & official web catalog search. Leave the API key field blank unless you want to use your own Gemini key.",
    placeholderReplace: "Optional: paste custom Gemini key...",
    removeKey: "Reset Key",
    modelLabel: "Gemini Vision Model",
    storeName: "Default Store Name",
    shelfCur: "Shelf Currency (Source)",
    sellCur: "Selling Currency (Store)",
    exRate: "Exchange Rate",
    priceAdj: "Default Price Change (±%)",
    autoEnrich: "Auto-Fetch Web Photos (Max Items)",
    dedup: "Automatically merge duplicate side-by-side items on the same shelf",
    cancel: "Cancel",
    save: "Save Settings",
  },
  th: {
    title: "ตั้งค่าร้านค้าและระบบ AI",
    aiBoxTitle: "ระบบ Gemini Vision AI",
    connected: "เปิดใช้งานแล้ว",
    activeDefault: "พร้อมใช้งานในตัว",
    aiBoxDesc:
      "ShelfDrop AI เปิดใช้งานระบบ AI วิเคราะห์ภาพและดึงภาพจากเว็บให้อัตโนมัติแล้ว เว้นช่องนี้ว่างไว้ได้ เว้นแต่ต้องการใช้คีย์ Gemini ส่วนตัว",
    placeholderReplace: "ไม่บังคับ: วางคีย์ Gemini ส่วนตัว...",
    removeKey: "ล้างคีย์",
    modelLabel: "โมเดล Gemini Vision",
    storeName: "ชื่อร้านค้าเริ่มต้น",
    shelfCur: "สกุลเงินป้ายราคา (ต้นทาง)",
    sellCur: "สกุลเงินขาย (ร้านค้า)",
    exRate: "อัตราแลกเปลี่ยน",
    priceAdj: "ปรับราคาเริ่มต้น (±%)",
    autoEnrich: "จำนวนสินค้าที่ดึงภาพเว็บอัตโนมัติ",
    dedup: "รวมสินค้าที่ซ้ำกันบนชั้นวางเดียวกันโดยอัตโนมัติ",
    cancel: "ยกเลิก",
    save: "บันทึกการตั้งค่า",
  },
  he: {
    title: "הגדרות חנות ומנוע AI",
    aiBoxTitle: "מנוע Gemini Vision AI",
    connected: "פעיל ומחובר",
    activeDefault: "פעיל מובנה",
    aiBoxDesc:
      "ShelfDrop AI כבר כוללת מנוע Vision AI וחיפוש תמונות קטלוג רשמיות מהרשת. השאר ריק אלא אם תרצה להשתמש במפתח Gemini אישי משלך.",
    placeholderReplace: "אופציונלי: הדבק מפתח Gemini אישי...",
    removeKey: "אפס מפתח",
    modelLabel: "מודל Gemini Vision",
    storeName: "שם חנות ברירת מחדל",
    shelfCur: "מטבע תווית מקור",
    sellCur: "מטבע מכירה בחנות",
    exRate: "שער המרה",
    priceAdj: "שינוי מחיר ברירת מחדל (±%)",
    autoEnrich: "כמות מוצרים לשליפת תמונות מהרשת",
    dedup: "אחד אוטומטית מוצרים זהים שעומדים אחד ליד השני באותה שורה",
    cancel: "ביטול",
    save: "שמור הגדרות",
  },
};

export const SettingsModal: React.FC<Props> = ({ settings, onClose, onSaved }) => {
  const { lang } = useI18n();
  const c = SET_COPY[lang];
  const [geminiKey, setGeminiKey] = useState("");
  const [geminiModel, setGeminiModel] = useState(settings.gemini_model);
  const [storeName, setStoreName] = useState(settings.store_name);
  const [shelfCurrency, setShelfCurrency] = useState(settings.default_shelf_currency);
  const [sellCurrency, setSellCurrency] = useState(settings.default_sell_currency);
  const [exchangeRate, setExchangeRate] = useState(String(settings.default_exchange_rate));
  const [markup, setMarkup] = useState(String(settings.default_markup_percent));
  const [deduplicate, setDeduplicate] = useState(settings.deduplicate_facings);
  const [autoEnrichLimit, setAutoEnrichLimit] = useState(String(settings.auto_enrich_limit));
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await api.updateSettings({
        gemini_api_key: geminiKey.trim() || undefined,
        gemini_model: geminiModel,
        store_name: storeName,
        default_shelf_currency: shelfCurrency,
        default_sell_currency: sellCurrency,
        default_exchange_rate: parseFloat(exchangeRate) || 0.03,
        default_markup_percent: parseFloat(markup) || 25,
        deduplicate_facings: deduplicate,
        auto_enrich_limit: Math.max(0, parseInt(autoEnrichLimit, 10) || 35),
      });
      onSaved(updated);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const clearGeminiKey = async () => {
    setSaving(true);
    try {
      const updated = await api.updateSettings({ gemini_api_key: "__CLEAR__" });
      onSaved(updated);
      setGeminiKey("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-xl w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            <h2 className="text-lg font-extrabold text-slate-900">{c.title}</h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[76vh] overflow-y-auto">
          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-indigo-950">
                <Key className="w-4 h-4 text-indigo-600" />
                {c.aiBoxTitle}
              </div>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                {settings.has_gemini_key ? `${c.connected} (${settings.gemini_api_key_masked})` : c.activeDefault}
              </span>
            </div>
            <p className="text-xs text-indigo-900/80 leading-relaxed">{c.aiBoxDesc}</p>
            <div className="flex gap-2">
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder={c.placeholderReplace}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-indigo-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                dir="ltr"
              />
              {settings.has_gemini_key && (
                <button
                  type="button"
                  onClick={clearGeminiKey}
                  className="px-3 py-2 rounded-xl border border-rose-200 bg-white text-rose-600 text-xs font-semibold hover:bg-rose-50"
                >
                  {c.removeKey}
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-indigo-950 mb-1">{c.modelLabel}</label>
              <select
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-indigo-200 bg-white text-sm"
                dir="ltr"
              >
                <option value="gemini-3.5-flash">gemini-3.5-flash (Recommended)</option>
                <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Fast)</option>
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                <option value="gemini-pro-latest">gemini-pro-latest (Max Accuracy)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">{c.storeName}</label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{c.shelfCur}</label>
              <select
                value={shelfCurrency}
                onChange={(e) => setShelfCurrency(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="THB">THB (฿)</option>
                <option value="USD">USD ($)</option>
                <option value="ILS">ILS (₪)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{c.sellCur}</label>
              <select
                value={sellCurrency}
                onChange={(e) => {
                  const next = e.target.value;
                  setSellCurrency(next);
                  if (settings.exchange_presets && settings.exchange_presets[next]) {
                    setExchangeRate(String(settings.exchange_presets[next]));
                  }
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="USD">USD ($)</option>
                <option value="THB">THB (฿)</option>
                <option value="ILS">ILS (₪)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{c.exRate}</label>
              <input
                type="number"
                step="0.01"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{c.priceAdj}</label>
              <input
                type="number"
                min={-90}
                max={500}
                value={markup}
                onChange={(e) => setMarkup(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                dir="ltr"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">{c.autoEnrich}</label>
              <input
                type="number"
                min={0}
                max={50}
                value={autoEnrichLimit}
                onChange={(e) => setAutoEnrichLimit(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                dir="ltr"
              />
            </div>

            <label className="sm:col-span-2 flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={deduplicate}
                onChange={(e) => setDeduplicate(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span className="text-xs font-medium text-slate-700">{c.dedup}</span>
            </label>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700"
          >
            {c.cancel}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 flex items-center gap-1.5"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {c.save}
          </button>
        </div>
      </div>
    </div>
  );
};
