import React, { useMemo, useState } from "react";
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Hash,
  Loader2,
  RotateCcw,
  Save,
  Tag,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import { useI18n, type Lang } from "../i18n";
import type { AppSettings, ListingPreset, ScanRecord } from "../types";

interface Props {
  scan: ScanRecord;
  isMasterCatalog: boolean;
  settings: AppSettings | null;
  onScanUpdated: (scan: ScanRecord) => void;
  onSettingsUpdated: (settings: AppSettings) => void;
  onToast: (kind: "ok" | "err", text: string) => void;
}

const SKU_TOKENS = ["source", "cost", "date", "bin", "category", "condition", "number"] as const;

const COPY: Record<
  Lang,
  {
    barTitle: string;
    barSub: string;
    tabSku: string;
    tabPresets: string;
    formatLabel: string;
    previewLabel: string;
    sourceLabel: string;
    sourcePlaceholder: string;
    binLabel: string;
    binPlaceholder: string;
    dateLabel: string;
    nextCounter: (n: number) => string;
    resetCounter: string;
    generateBtn: string;
    overwriteManual: string;
    manualNote: string;
    skuDone: (n: number, next: number) => string;
    counterResetDone: string;
    presetSelect: string;
    presetNew: string;
    presetName: string;
    presetNamePh: string;
    categoryLabel: string;
    conditionLabel: string;
    shippingLabel: string;
    markupLabel: string;
    footerLabel: string;
    footerPh: string;
    savedFooterSelect: string;
    saveFooterBtn: string;
    savePresetBtn: string;
    applyAllBtn: (count: number) => string;
    presetSaved: string;
    presetApplied: (n: number) => string;
  }
> = {
  en: {
    barTitle: "SKU Builder & Listing Presets",
    barSub: "Cost / Source / Bin tracking, sequential SKUs & reusable store templates",
    tabSku: "SKU Builder",
    tabPresets: "Presets & Description Footer",
    formatLabel: "SKU format",
    previewLabel: "Live preview",
    sourceLabel: "Default source",
    sourcePlaceholder: "e.g. Target, 7-Eleven, Costco",
    binLabel: "Default bin #",
    binPlaceholder: "e.g. A3",
    dateLabel: "Date",
    nextCounter: (n) => `Next #${String(n).padStart(3, "0")} (synced across devices)`,
    resetCounter: "Reset to 1",
    generateBtn: "Generate SKUs",
    overwriteManual: "Overwrite manually edited SKUs",
    manualNote: "Manually typed SKUs stay locked unless checked.",
    skuDone: (n, next) => `Generated ${n} SKUs. Next sequential number: #${String(next).padStart(3, "0")}.`,
    counterResetDone: "SKU counter reset to 001.",
    presetSelect: "Saved presets",
    presetNew: "New preset",
    presetName: "Preset name",
    presetNamePh: "e.g. Cosmetics US, Whatnot Live, Vintage",
    categoryLabel: "Category",
    conditionLabel: "Condition",
    shippingLabel: "Shipping profile",
    markupLabel: "Markup %",
    footerLabel: "Description footer (appended to all items)",
    footerPh: "e.g. Ships within 24h. Smoke-free home. Bundle items to save on shipping.",
    savedFooterSelect: "Insert saved footer",
    saveFooterBtn: "Save footer",
    savePresetBtn: "Save preset",
    applyAllBtn: (n) => `Apply to all ${n} items`,
    presetSaved: "Preset saved to your account.",
    presetApplied: (n) => `Applied defaults and footer to ${n} items.`,
  },
  th: {
    barTitle: "ตัวสร้าง SKU และพรีเซ็ตร้านค้า",
    barSub: "ติดตามแหล่งซื้อ ต้นทุน ชั้นเก็บ เลขรันข้ามเครื่อง และข้อความท้ายรายละเอียด",
    tabSku: "ตัวสร้าง SKU",
    tabPresets: "พรีเซ็ต & ข้อความท้ายสินค้า",
    formatLabel: "รูปแบบ SKU",
    previewLabel: "ตัวอย่าง SKU",
    sourceLabel: "แหล่งซื้อเริ่มต้น",
    sourcePlaceholder: "เช่น 7-Eleven, จตุจักร, ประตูน้ำ",
    binLabel: "ชั้นเก็บ / กล่อง #",
    binPlaceholder: "เช่น A3",
    dateLabel: "วันที่",
    nextCounter: (n) => `เลขถัดไป #${String(n).padStart(3, "0")} (ซิงค์ทุกเครื่อง)`,
    resetCounter: "รีเซ็ตเป็น 1",
    generateBtn: "สร้าง SKU ทั้งหมด",
    overwriteManual: "เขียนทับ SKU ที่แก้ด้วยมือ",
    manualNote: "SKU ที่พิมพ์เองจะไม่ถูกเขียนทับโดยอัตโนมัติ",
    skuDone: (n, next) => `สร้าง SKU แล้ว ${n} รายการ เลขถัดไป #${String(next).padStart(3, "0")}`,
    counterResetDone: "รีเซ็ตตัวนับ SKU เป็น 001 แล้ว",
    presetSelect: "พรีเซ็ตที่บันทึกไว้",
    presetNew: "สร้างพรีเซ็ตใหม่",
    presetName: "ชื่อพรีเซ็ต",
    presetNamePh: "เช่น เครื่องสำอาง, เสื้อผ้ามือสอง, ไลฟ์สด",
    categoryLabel: "หมวดหมู่",
    conditionLabel: "สภาพสินค้า",
    shippingLabel: "โปรไฟล์ค่าส่ง",
    markupLabel: "กำไร %",
    footerLabel: "ข้อความต่อท้ายคำอธิบาย (เพิ่มให้ทุกรายการ)",
    footerPh: "เช่น ส่งไวภายใน 24 ชม. ของแท้ 100% สั่งรวมหลายชิ้นลดค่าส่ง",
    savedFooterSelect: "แทรกข้อความที่บันทึกไว้",
    saveFooterBtn: "บันทึกข้อความ",
    savePresetBtn: "บันทึกพรีเซ็ต",
    applyAllBtn: (n) => `ใช้กับทั้ง ${n} รายการ`,
    presetSaved: "บันทึกพรีเซ็ตลงบัญชีแล้ว",
    presetApplied: (n) => `อัปเดตค่าตั้งต้นและข้อความให้ ${n} รายการแล้ว`,
  },
  he: {
    barTitle: "בונה SKU ותבניות שמורות (Presets)",
    barSub: "מעקב מקור/עלות/מדף אחסון, מספור רץ בין מכשירים ותוספת קבועה לתיאור",
    tabSku: "בונה SKU",
    tabPresets: "תבניות ותוספת תיאור",
    formatLabel: "תבנית SKU",
    previewLabel: "תצוגה מקדימה",
    sourceLabel: "מקור קנייה (Source)",
    sourcePlaceholder: "למשל Target, 7-Eleven, סיטונאי",
    binLabel: "מיקום במחסן (Bin #)",
    binPlaceholder: "למשל A3",
    dateLabel: "תאריך",
    nextCounter: (n) => `מספר רץ הבא #${String(n).padStart(3, "0")} (מסונכרן בין מכשירים)`,
    resetCounter: "אפס ל-1",
    generateBtn: "צור SKU לכל המוצרים",
    overwriteManual: "דרוס גם SKU שנערך ידנית",
    manualNote: "SKU שהקלדת ידנית נעול ולא יידרס אוטומטית.",
    skuDone: (n, next) => `נוצרו ${n} מק"טים. המספר הרץ הבא: #${String(next).padStart(3, "0")}.`,
    counterResetDone: "המונה אופס ל-001.",
    presetSelect: "תבניות שמורות",
    presetNew: "תבנית חדשה",
    presetName: "שם התבנית",
    presetNamePh: "למשל קוסמטיקה ארה״ב, שידור Whatnot, בגדים",
    categoryLabel: "קטגוריה",
    conditionLabel: "מצב מוצר",
    shippingLabel: "פרופיל משלוח",
    markupLabel: "אחוז רווח",
    footerLabel: "טקסט קבוע שיתווסף בסוף תיאור כל מוצר",
    footerPh: "למשל: משלוח תוך 24 שעות. מוצרים מקוריים בלבד. איחוד משלוחים בהזמנת מספר פריטים.",
    savedFooterSelect: "הוסף תבנית טקסט שמורה",
    saveFooterBtn: "שמור טקסט",
    savePresetBtn: "שמור תבנית",
    applyAllBtn: (n) => `החל על כל ${n} המוצרים`,
    presetSaved: "התבנית נשמרה בחשבון שלך.",
    presetApplied: (n) => `התבנית והתיאור הקבוע הוחלו על ${n} מוצרים.`,
  },
};

export const PowerSellerPanel: React.FC<Props> = ({
  scan,
  isMasterCatalog,
  settings,
  onScanUpdated,
  onSettingsUpdated,
  onToast,
}) => {
  const { lang } = useI18n();
  const c = COPY[lang];

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"sku" | "presets">("sku");

  // SKU builder state
  const [skuFormat, setSkuFormat] = useState(
    settings?.sku_format || "{source}-{cost}-{date}-{bin}-{number}"
  );
  const [defaultSource, setDefaultSource] = useState(settings?.saved_sources?.[0] || "");
  const [defaultBin, setDefaultBin] = useState("");
  const [defaultDate, setDefaultDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [overwriteLocked, setOverwriteLocked] = useState(false);
  const [busySku, setBusySku] = useState(false);

  // Presets state
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [presetName, setPresetName] = useState("");
  const [presetCategory, setPresetCategory] = useState("");
  const [presetCondition, setPresetCondition] = useState("New");
  const [presetShipping, setPresetShipping] = useState("0-1 lb");
  const [presetMarkup, setPresetMarkup] = useState<string>(String(scan.markup_percent ?? 25));
  const [presetSource, setPresetSource] = useState("");
  const [presetFooter, setPresetFooter] = useState("");
  const [busyPreset, setBusyPreset] = useState(false);

  const counter = settings?.sku_counter ?? 1;
  const savedSources = settings?.saved_sources ?? [];
  const presets = settings?.listing_presets ?? [];
  const savedDescs = settings?.saved_descriptions ?? [];

  const liveSkuPreview = useMemo(() => {
    const clean = (v: string, max = 12) => v.trim().toLowerCase().replace(/[^a-z0-9.]+/g, "").slice(0, max);
    const parts = defaultDate.split("-");
    const dateTok = parts.length === 3 ? `${parts[1]}${parts[2]}${parts[0].slice(-2)}` : "122726";
    const sampleCost = scan.products[0]?.cost_price ?? (scan.products[0]?.shelf_price ? Number((scan.products[0].shelf_price * scan.exchange_rate).toFixed(2)) : 4.99);
    const map: Record<string, string> = {
      source: clean(defaultSource || "shop"),
      cost: String(sampleCost).replace(/\.00$/, ""),
      date: dateTok,
      bin: clean(defaultBin || "a1", 8),
      category: clean(scan.products[0]?.category || "care", 8),
      condition: "new",
      number: String(counter).padStart(3, "0"),
    };
    let out = skuFormat;
    for (const [k, v] of Object.entries(map)) {
      out = out.split(`{${k}}`).join(v);
    }
    return out.replace(/-{2,}/g, "-").replace(/^-|-$/g, "").toUpperCase() || `SHF-${String(counter).padStart(3, "0")}`;
  }, [skuFormat, defaultSource, defaultBin, defaultDate, counter, scan]);

  const appendToken = (tok: string) => {
    const piece = `{${tok}}`;
    setSkuFormat((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return piece;
      return trimmed.endsWith("-") ? `${trimmed}${piece}` : `${trimmed}-${piece}`;
    });
  };

  const handleGenerateSkus = async () => {
    setBusySku(true);
    try {
      const res = await api.generateSkus({
        scan_id: isMasterCatalog ? "master" : scan.id,
        master: isMasterCatalog,
        sku_format: skuFormat,
        default_source: defaultSource,
        default_bin: defaultBin,
        default_date: defaultDate,
        overwrite_locked: overwriteLocked,
      });
      onScanUpdated(res.scan);
      if (settings) {
        onSettingsUpdated({
          ...settings,
          sku_format: res.sku_format,
          sku_counter: res.next_counter,
          saved_sources: res.saved_sources,
        });
      }
      onToast("ok", c.skuDone(res.updated_count, res.next_counter));
    } catch (e) {
      onToast("err", e instanceof Error ? e.message : "SKU generation failed");
    } finally {
      setBusySku(false);
    }
  };

  const handleResetCounter = async () => {
    setBusySku(true);
    try {
      const res = await api.resetSkuCounter(1, skuFormat);
      if (settings) {
        onSettingsUpdated({ ...settings, sku_counter: res.sku_counter, sku_format: res.sku_format });
      }
      onToast("ok", c.counterResetDone);
    } catch (e) {
      onToast("err", e instanceof Error ? e.message : "Reset failed");
    } finally {
      setBusySku(false);
    }
  };

  const loadPresetIntoForm = (preset: ListingPreset) => {
    setSelectedPresetId(preset.id);
    setPresetName(preset.name);
    setPresetCategory(preset.category);
    setPresetCondition(preset.condition || "New");
    setPresetShipping(preset.shipping_profile || "");
    setPresetMarkup(String(preset.markup_percent ?? 25));
    setPresetSource(preset.source_store || "");
    setPresetFooter(preset.custom_description_footer || "");
  };

  const handleSavePreset = async () => {
    setBusyPreset(true);
    try {
      const res = await api.savePreset({
        id: selectedPresetId || undefined,
        name: presetName.trim() || presetCategory.trim() || "Store Preset",
        category: presetCategory,
        condition: presetCondition,
        shipping_profile: presetShipping,
        markup_percent: Number(presetMarkup) || 0,
        source_store: presetSource,
        custom_description_footer: presetFooter,
      });
      setSelectedPresetId(res.preset.id);
      if (settings) {
        onSettingsUpdated({ ...settings, listing_presets: res.listing_presets });
      }
      onToast("ok", c.presetSaved);
    } catch (e) {
      onToast("err", e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusyPreset(false);
    }
  };

  const handleDeletePreset = async (id: string) => {
    setBusyPreset(true);
    try {
      const res = await api.deletePreset(id);
      if (selectedPresetId === id) setSelectedPresetId("");
      if (settings) {
        onSettingsUpdated({ ...settings, listing_presets: res.listing_presets });
      }
    } finally {
      setBusyPreset(false);
    }
  };

  const handleSaveFooterTemplate = async () => {
    if (!presetFooter.trim()) return;
    setBusyPreset(true);
    try {
      const res = await api.saveDescriptionTemplate({
        name: presetName.trim() || presetFooter.trim().slice(0, 28),
        body: presetFooter.trim(),
      });
      if (settings) {
        onSettingsUpdated({ ...settings, saved_descriptions: res.saved_descriptions });
      }
      onToast("ok", c.presetSaved);
    } finally {
      setBusyPreset(false);
    }
  };

  const handleApplyPreset = async () => {
    setBusyPreset(true);
    try {
      const res = await api.applyPresetToScan(isMasterCatalog ? "master" : scan.id, {
        category: presetCategory,
        condition: presetCondition,
        shipping_profile: presetShipping,
        source_store: presetSource,
        markup_percent: presetMarkup === "" ? null : Number(presetMarkup),
        custom_description_footer: presetFooter,
      });
      onScanUpdated(res.scan);
      onToast("ok", c.presetApplied(res.applied_count));
    } catch (e) {
      onToast("err", e instanceof Error ? e.message : "Apply failed");
    } finally {
      setBusyPreset(false);
    }
  };

  return (
    <section className="bg-white rounded-[14px] border border-[#111315]/10 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-[#FAF9F6] transition-colors"
      >
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[#111315] flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#4B525A] shrink-0" strokeWidth={1.75} />
            <span>{c.barTitle}</span>
          </div>
          <div className="text-xs text-[#78808A] mt-0.5 truncate">{c.barSub}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-block font-mono-num text-xs px-2.5 py-1 rounded-[8px] bg-[#F3F2EE] text-[#111315]">
            {liveSkuPreview}
          </span>
          {open ? (
            <ChevronUp className="w-4 h-4 text-[#4B525A]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#4B525A]" />
          )}
        </div>
      </button>

      {open && (
        <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-[#111315]/10 space-y-4">
          {/* Clean Two-Tab Switcher */}
          <div className="inline-flex bg-[#F3F2EE] p-1 rounded-[10px] border border-[#111315]/10">
            <button
              type="button"
              onClick={() => setTab("sku")}
              className={`px-3.5 py-1.5 rounded-[8px] text-xs font-medium flex items-center gap-1.5 transition-colors ${
                tab === "sku" ? "bg-white text-[#111315] shadow-sm" : "text-[#4B525A] hover:text-[#111315]"
              }`}
            >
              <Hash className="w-3.5 h-3.5" strokeWidth={1.75} />
              {c.tabSku}
            </button>
            <button
              type="button"
              onClick={() => setTab("presets")}
              className={`px-3.5 py-1.5 rounded-[8px] text-xs font-medium flex items-center gap-1.5 transition-colors ${
                tab === "presets" ? "bg-white text-[#111315] shadow-sm" : "text-[#4B525A] hover:text-[#111315]"
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" strokeWidth={1.75} />
              {c.tabPresets}
            </button>
          </div>

          {tab === "sku" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 space-y-2.5">
                  <label className="block text-xs font-medium text-[#4B525A]">
                    {c.formatLabel}
                  </label>
                  <input
                    type="text"
                    value={skuFormat}
                    onChange={(e) => setSkuFormat(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/20 bg-[#FAF9F6] font-mono-num text-sm text-[#111315]"
                    dir="ltr"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {SKU_TOKENS.map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => appendToken(tok)}
                        className="px-2.5 py-1 rounded-[8px] bg-[#F3F2EE] hover:bg-[#E7E5DF] text-xs font-mono-num text-[#111315] transition-colors"
                      >
                        +{tok}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-2">
                  <div className="text-xs font-medium text-[#4B525A]">{c.previewLabel}</div>
                  <div
                    className="px-3.5 py-2.5 rounded-[10px] bg-[#111315] text-white font-mono-num text-sm font-medium tracking-tight"
                    dir="ltr"
                  >
                    {liveSkuPreview}
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#78808A]">
                    <span>{c.nextCounter(counter)}</span>
                    <button
                      type="button"
                      onClick={handleResetCounter}
                      disabled={busySku}
                      className="text-[#C93D1D] hover:underline flex items-center gap-1 font-medium"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {c.resetCounter}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4B525A] mb-1">
                    {c.sourceLabel}
                  </label>
                  <input
                    type="text"
                    list="shelfdrop-saved-sources"
                    value={defaultSource}
                    onChange={(e) => setDefaultSource(e.target.value)}
                    placeholder={c.sourcePlaceholder}
                    className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white text-sm text-[#111315]"
                  />
                  <datalist id="shelfdrop-saved-sources">
                    {savedSources.map((src) => (
                      <option key={src} value={src} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B525A] mb-1">
                    {c.binLabel}
                  </label>
                  <input
                    type="text"
                    value={defaultBin}
                    onChange={(e) => setDefaultBin(e.target.value)}
                    placeholder={c.binPlaceholder}
                    className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white text-sm text-[#111315]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B525A] mb-1">
                    {c.dateLabel}
                  </label>
                  <input
                    type="date"
                    value={defaultDate}
                    onChange={(e) => setDefaultDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white text-sm text-[#111315]"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-[#4B525A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overwriteLocked}
                    onChange={(e) => setOverwriteLocked(e.target.checked)}
                    className="rounded border-[#111315]/30 accent-[#111315]"
                  />
                  <span>{c.overwriteManual}</span>
                  <span className="text-[#78808A] hidden sm:inline">({c.manualNote})</span>
                </label>

                <button
                  type="button"
                  onClick={handleGenerateSkus}
                  disabled={busySku}
                  className="min-h-[40px] px-4 rounded-[10px] bg-[#111315] hover:bg-[#26292E] text-white text-xs sm:text-sm font-medium flex items-center gap-2 disabled:opacity-60 transition-colors"
                >
                  {busySku ? <Loader2 className="w-4 h-4 animate-spin" /> : <Hash className="w-4 h-4" />}
                  {c.generateBtn}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {presets.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#4B525A]">{c.presetSelect}</div>
                  <div className="flex flex-wrap gap-2">
                    {presets.map((pr) => (
                      <div
                        key={pr.id}
                        className={`inline-flex items-center rounded-[10px] border text-xs ${
                          selectedPresetId === pr.id
                            ? "border-[#111315] bg-[#111315] text-white"
                            : "border-[#111315]/15 bg-[#FAF9F6] text-[#111315]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => loadPresetIntoForm(pr)}
                          className="px-3 py-1.5 font-medium"
                        >
                          {pr.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePreset(pr.id)}
                          className="px-2 py-1.5 opacity-70 hover:opacity-100"
                          aria-label={`Delete ${pr.name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPresetId("");
                        setPresetName("");
                      }}
                      className="px-3 py-1.5 rounded-[10px] border border-dashed border-[#111315]/25 text-xs text-[#4B525A] hover:text-[#111315]"
                    >
                      + {c.presetNew}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4B525A] mb-1">
                    {c.presetName}
                  </label>
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder={c.presetNamePh}
                    className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B525A] mb-1">
                    {c.categoryLabel}
                  </label>
                  <input
                    type="text"
                    value={presetCategory}
                    onChange={(e) => setPresetCategory(e.target.value)}
                    placeholder="Personal Care / Apparel"
                    className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B525A] mb-1">
                    {c.conditionLabel}
                  </label>
                  <select
                    value={presetCondition}
                    onChange={(e) => setPresetCondition(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 text-sm bg-white"
                  >
                    <option value="New">New</option>
                    <option value="Like New">Like New</option>
                    <option value="Good">Good</option>
                    <option value="Pre-owned">Pre-owned</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B525A] mb-1">
                    {c.shippingLabel}
                  </label>
                  <input
                    type="text"
                    value={presetShipping}
                    onChange={(e) => setPresetShipping(e.target.value)}
                    placeholder="0-1 lb / EMS"
                    className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B525A] mb-1">
                    {c.markupLabel}
                  </label>
                  <input
                    type="number"
                    value={presetMarkup}
                    onChange={(e) => setPresetMarkup(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 text-sm font-mono-num"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#4B525A]">{c.footerLabel}</label>
                  <div className="flex items-center gap-2">
                    {savedDescs.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          const found = savedDescs.find((d) => d.id === e.target.value);
                          if (found) setPresetFooter(found.body);
                        }}
                        className="px-2.5 py-1 rounded-[8px] border border-[#111315]/15 text-xs bg-white text-[#4B525A]"
                      >
                        <option value="">{c.savedFooterSelect}</option>
                        {savedDescs.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveFooterTemplate}
                      disabled={busyPreset || !presetFooter.trim()}
                      className="text-xs font-medium text-[#C93D1D] hover:underline disabled:opacity-40"
                    >
                      {c.saveFooterBtn}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={presetFooter}
                  onChange={(e) => setPresetFooter(e.target.value)}
                  placeholder={c.footerPh}
                  className="w-full px-3 py-2 rounded-[10px] border border-[#111315]/15 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleSavePreset}
                  disabled={busyPreset}
                  className="min-h-[40px] px-4 rounded-[10px] border border-[#111315]/20 bg-white hover:bg-[#FAF9F6] text-[#111315] text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors"
                >
                  <Save className="w-4 h-4" strokeWidth={1.75} />
                  {c.savePresetBtn}
                </button>
                <button
                  type="button"
                  onClick={handleApplyPreset}
                  disabled={busyPreset}
                  className="min-h-[40px] px-4 rounded-[10px] bg-[#111315] hover:bg-[#26292E] text-white text-xs sm:text-sm font-medium flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                >
                  {busyPreset && <Loader2 className="w-4 h-4 animate-spin" />}
                  {c.applyAllBtn(scan.products.length)}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
