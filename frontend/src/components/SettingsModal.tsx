import React, { useState } from "react";
import { Key, Loader2, Save, Sparkles, X } from "lucide-react";
import { api } from "../api";
import type { AppSettings } from "../types";

interface Props {
  settings: AppSettings;
  onClose: () => void;
  onSaved: (updated: AppSettings) => void;
}

export const SettingsModal: React.FC<Props> = ({ settings, onClose, onSaved }) => {
  const [geminiKey, setGeminiKey] = useState("");
  const [geminiModel, setGeminiModel] = useState(settings.gemini_model);
  const [storeName, setStoreName] = useState(settings.store_name);
  const [shelfCurrency, setShelfCurrency] = useState(settings.default_shelf_currency);
  const [sellCurrency, setSellCurrency] = useState(settings.default_sell_currency);
  const [exchangeRate, setExchangeRate] = useState(String(settings.default_exchange_rate));
  const [markup, setMarkup] = useState(String(settings.default_markup_percent));
  const [confidence, setConfidence] = useState(String(settings.detection_confidence));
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
        default_exchange_rate: parseFloat(exchangeRate) || 0.11,
        default_markup_percent: parseFloat(markup) || 45,
        detection_confidence: parseFloat(confidence) || 0.12,
        deduplicate_facings: deduplicate,
        auto_enrich_limit: Math.max(0, parseInt(autoEnrichLimit, 10) || 0),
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
            <h2 className="text-lg font-extrabold text-slate-900">הגדרות מנוע Vision AI וחנות</h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[76vh] overflow-y-auto">
          {/* Gemini API section */}
          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200/70 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-indigo-950">
                <Key className="w-4 h-4 text-indigo-600" />
                מפתח Gemini Vision API (שדרוג היברידי)
              </div>
              {settings.has_gemini_key ? (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                  מחובר ({settings.gemini_api_key_masked})
                </span>
              ) : (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                  מצב מקומי (YOLO + OCR)
                </span>
              )}
            </div>
            <p className="text-xs text-indigo-900/80 leading-relaxed">
              בלי מפתח, המערכת רצה מקומית עם <strong>YOLO-World + RapidOCR</strong>. הזנת מפתח Gemini
              משדרגת אוטומטית את הזיהוי לקריאה מדויקת של תוויות בתאילנדית/אנגלית, מותגים, מחירים,
              איחוד כפילויות סמנטי וכתיבת תיאורים בעברית.
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder={
                  settings.has_gemini_key
                    ? "הדבק מפתח חדש כדי להחליף..."
                    : "AIzaSy..."
                }
                className="flex-1 px-3.5 py-2 rounded-xl border border-indigo-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                dir="ltr"
              />
              {settings.has_gemini_key && (
                <button
                  type="button"
                  onClick={clearGeminiKey}
                  className="px-3 py-2 rounded-xl border border-rose-200 bg-white text-rose-600 text-xs font-semibold hover:bg-rose-50"
                >
                  הסר מפתח
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-indigo-950 mb-1">מודל Gemini</label>
              <select
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-white text-sm"
                dir="ltr"
              >
                <option value="gemini-3.5-flash">gemini-3.5-flash (Recommended • Fast & Accurate)</option>
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Ultra-Fast / Lowest Cost)</option>
                <option value="gemini-pro-latest">gemini-pro-latest (Max Accuracy)</option>
              </select>
            </div>
          </div>

          {/* Store & Pricing defaults */}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">שם החנות</label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">מטבע מדף (מקור)</label>
              <select
                value={shelfCurrency}
                onChange={(e) => setShelfCurrency(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              >
                <option value="THB">THB (฿ באט תאילנדי)</option>
                <option value="ILS">ILS (₪ שקל)</option>
                <option value="USD">USD ($ דולר)</option>
                <option value="EUR">EUR (€ אירו)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">מטבע מכירה (חנות)</label>
              <select
                value={sellCurrency}
                onChange={(e) => {
                  const next = e.target.value;
                  setSellCurrency(next);
                  if (settings.exchange_presets && settings.exchange_presets[next]) {
                    setExchangeRate(String(settings.exchange_presets[next]));
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              >
                <option value="ILS">ILS (₪ שקל)</option>
                <option value="USD">USD ($ דולר)</option>
                <option value="EUR">EUR (€ אירו)</option>
                <option value="THB">THB (฿ באט)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">שער המרה</label>
              <input
                type="number"
                step="0.01"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                שינוי מחיר (% שלילי=הוזלה / חיובי=ייקור)
              </label>
              <input
                type="number"
                min={-90}
                max={500}
                value={markup}
                onChange={(e) => setMarkup(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                סף ביטחון YOLO ({confidence})
              </label>
              <input
                type="range"
                min="0.06"
                max="0.45"
                step="0.02"
                value={confidence}
                onChange={(e) => setConfidence(e.target.value)}
                className="w-full accent-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                העשרה אוטומטית (כמות מוצרים)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={autoEnrichLimit}
                onChange={(e) => setAutoEnrichLimit(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <label className="col-span-2 flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={deduplicate}
                onChange={(e) => setDeduplicate(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span className="text-xs font-medium text-slate-700">
                אחד אוטומטית מוצרים זהים שעומדים אחד ליד השני במדף (Facing Deduplication)
              </span>
            </label>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700"
          >
            ביטול
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 flex items-center gap-1.5"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            שמור הגדרות
          </button>
        </div>
      </div>
    </div>
  );
};
