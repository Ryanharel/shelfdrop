import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Download,
  FileSpreadsheet,
  Globe,
  HelpCircle,
  History,
  Laptop,
  Layers,
  Loader2,
  LogOut,
  Plug,
  RotateCcw,
  Rocket,
  Search,
  Settings,
  ShoppingBag,
  Smartphone,
  Store,
  Trash2,
  TrendingDown,
  Upload,
  User,
  X,
} from "lucide-react";
import { ApiError, api, type ExportCsvFormat } from "./api";
import { BillingModal } from "./components/BillingModal";
import { CsvImportHelperModal } from "./components/CsvImportHelperModal";
import { InstantStorefront } from "./components/InstantStorefront";
import { IntegrationsModal } from "./components/IntegrationsModal";
import { LandingPage } from "./components/LandingPage";
import { LoginView } from "./components/LoginView";
import { PowerSellerPanel } from "./components/PowerSellerPanel";
import { ProductCard } from "./components/ProductCard";
import { ProductModal } from "./components/ProductModal";
import { SellerStoreOrdersView } from "./components/SellerStoreOrdersView";
import { SettingsModal } from "./components/SettingsModal";
import { ShelfOverlay } from "./components/ShelfOverlay";
import { StoreLaunchGuideModal } from "./components/StoreLaunchGuideModal";
import { StorefrontView } from "./components/StorefrontView";
import { LanguageSwitcher, useI18n } from "./i18n";
import {
  acquireScreenWakeLock,
  clearBatchQueue,
  loadInterruptedBatch,
  persistBatchQueue,
  queuedItemsToFiles,
  releaseScreenWakeLock,
  removeBatchQueueItem,
  type QueuedPhotoItem,
} from "./lib/draftRecovery";
import { prepareImageForUpload } from "./lib/imagePrep";
import type {
  AppSettings,
  HandoffState,
  ImageMode,
  IntegrationsView,
  ProductItem,
  RoundingMode,
  ScanRecord,
  ScanSummary,
  UserProfile,
  WalletStatus,
} from "./types";

type AppView = "workspace" | "storefront" | "my_store";

const PRICE_PRESETS = [-30, -20, -10, 0, 15, 30, 50, 100];

const UX_COPY = {
  en: {
    navMaster: "Master Catalog",
    navMyStore: "My Store & Orders",
    navGuide: "How to Sell?",
    close: "Close",
    scanningTitle: "AI is scanning your shelf photo...",
    scanningStageSingle: (name: string) =>
      `Detecting products, reading price tags & fetching official catalog photos for ${name}...`,
    scanningStageBatch: (i: number, total: number, name: string) =>
      `Batch scanning photo ${i} of ${total}: ${name}...`,
    pricingExactToast: "All prices updated to match the exact shelf prices (0%).",
    pricingUpToast: (p: number) => `All catalog prices increased by +${p}% above shelf price.`,
    pricingDownToast: (p: number) => `All catalog prices discounted by -${p}% below shelf price.`,
    enrichedToast: "Catalog enriched with official web packshots and specs!",
    connectFirstErr: (plat: string) =>
      `Connect your ${plat} store details first in the window that just opened — or use CSV Export / Instant Shop with zero setup!`,
    noFilterMatch: "No products match your current filter.",
    exportTips: {
      shopify: "Shopify CSV downloaded! Next: open Shopify Admin → Products → Import and upload this file.",
      woocommerce: "WooCommerce CSV downloaded! Next: open WordPress → Products → Import and upload this file.",
      ebay: "eBay US CSV downloaded! Next: open eBay Seller Hub → Reports → Uploads and upload this file.",
      amazon: "Amazon CSV downloaded! Next: open Amazon Seller Central → Catalog → Add Products via Upload.",
      shopee: "Shopee / Lazada CSV downloaded! Next: open Seller Centre → Mass Upload and drag this file in.",
      excel: "Excel catalog CSV downloaded! Ready to open in Excel or Google Sheets.",
    },
    connectShopifyBtn: "Connect Shopify API",
    publishShopifyBtn: "Publish to Shopify",
    connectWooBtn: "Connect WooCommerce",
    publishWooBtn: "Publish to WooCommerce",
    connectWebhookBtn: "Connect TikTok / Webhook",
    sendWebhookBtn: (lbl: string) => `Send to ${lbl}`,
    launchGuideBtn: "How to Upload?",
    onboardTitle: "How ShelfDrop AI works — 3 simple steps",
    onboardSteps: [
      {
        num: "1",
        title: "Snap or Upload Shelf Photos (Free)",
        desc: "Take 1 or up to 10 shelf photos from your phone. AI automatically crops every product, reads shelf prices & pulls official web packshots.",
      },
      {
        num: "2",
        title: "Set Your Profit Margin (±%)",
        desc: "Adjust all prices together in 1 click (e.g. +35% markup or -15% discount) and review auto-written product descriptions.",
      },
      {
        num: "3",
        title: "Sell Anywhere in 1 Click",
        desc: "No store? Share your Built-In Instant Shop (/s/your-shop) in 60s. Have a store? Auto-publish via API or download ready CSVs.",
      },
    ],
    btnOpenInstant: "Open My Instant Shop",
    btnOpenGuide: "See Full Store Launch Guide",
    settingsTitle: "General Settings",
    logoutTitle: "Sign out & switch Gmail account",
    loadError: "Error loading workspace",
    publishError: "Auto-publish failed",
    exportError: "Export failed",
    deletedSourcePhoto: "Original shelf photo permanently deleted — all extracted products remain safe!",
    deletedScan: "Scan and all associated images permanently deleted.",
    unlimitedFreeBadge: "∞ Unlimited Premium — Free Exports & Publishing",
    nextStepHeader: "Your products are ready! What would you like to do next?",
    step1Ready: (n: number) => `${n} products ready with official web photos & descriptions`,
    step2Label: "1. Set your profit margin",
    step3Label: "2. Choose how to sell",
    sellInstantCta: "Quick Shareable Catalog (DM / Chat)",
    sellInstantSub: "Share a catalog link on WhatsApp / LINE / TikTok — no shipping setup needed",
    sellExternalCta: "Upload to Marketplace / Download CSV",
    sellExternalSub: "Recommended: Shopify, Shopee, Lazada, TikTok, eBay, Amazon (platform handles shipping, payments & returns)",
    morePricing: "More pricing & currency options",
    hidePricing: "Hide pricing options",
    tabScan: "Scan",
    tabCatalog: "Catalog",
    tabShop: "My Shop",
    tabSell: "How to Sell",
  },
  th: {
    navMaster: "แคตตาล็อกรวม",
    navMyStore: "ร้านของฉัน & ออเดอร์",
    navGuide: "วิธีขาย & อัปโหลด",
    close: "ปิด",
    scanningTitle: "AI กำลังวิเคราะห์ภาพชั้นวางสินค้าของคุณ...",
    scanningStageSingle: (name: string) =>
      `กำลังแยกสินค้า อ่านป้ายราคา และดึงภาพแคตตาล็อกทางการจากเว็บ (${name})...`,
    scanningStageBatch: (i: number, total: number, name: string) =>
      `กำลังสแกนภาพที่ ${i} จาก ${total}: ${name}...`,
    pricingExactToast: "อัปเดตราคาทั้งหมดให้ตรงกับป้ายราคาบนชั้นวางแล้ว (0%)",
    pricingUpToast: (p: number) => `ปรับราคาสินค้าทั้งหมดเพิ่มขึ้น +${p}% เรียบร้อยแล้ว`,
    pricingDownToast: (p: number) => `ปรับลดราคาสินค้าทั้งหมดลง -${p}% เรียบร้อยแล้ว`,
    enrichedToast: "ดึงภาพสินค้าและรายละเอียดจากเว็บเรียบร้อยแล้ว!",
    connectFirstErr: (plat: string) =>
      `กรุณากรอกข้อมูลเชื่อมต่อร้าน ${plat} ในหน้าต่างที่เปิดขึ้นก่อน (หรือใช้ไฟล์ CSV / หน้าร้านสำเร็จรูปได้ทันที!)`,
    noFilterMatch: "ไม่พบสินค้าที่ตรงกับตัวกรอง",
    exportTips: {
      shopify: "ดาวน์โหลดไฟล์ Shopify CSV แล้ว! ขั้นตอนถัดไป: ไปที่ Shopify Admin → Products → Import",
      woocommerce: "ดาวน์โหลดไฟล์ Woo CSV แล้ว! ขั้นตอนถัดไป: ไปที่ WordPress → Products → Import",
      ebay: "ดาวน์โหลดไฟล์ eBay US CSV แล้ว! ขั้นตอนถัดไป: ไปที่ eBay Seller Hub → Reports → Uploads",
      amazon: "ดาวน์โหลดไฟล์ Amazon CSV แล้ว! ขั้นตอนถัดไป: ไปที่ Seller Central → Add Products via Upload",
      shopee: "ดาวน์โหลดไฟล์ Shopee / Lazada CSV แล้ว! ขั้นตอนถัดไป: ไปที่ Seller Centre → อัปโหลดแบบชุด (Mass Upload)",
      excel: "ดาวน์โหลดไฟล์ Excel CSV แล้ว! เปิดดูใน Excel หรือ Google Sheets ได้ทันที",
    },
    connectShopifyBtn: "เชื่อมต่อ Shopify API",
    publishShopifyBtn: "อัปโหลดขึ้น Shopify",
    connectWooBtn: "เชื่อมต่อ WooCommerce",
    publishWooBtn: "อัปโหลดขึ้น WooCommerce",
    connectWebhookBtn: "เชื่อมต่อ TikTok / Webhook",
    sendWebhookBtn: (lbl: string) => `ส่งไปยัง ${lbl}`,
    launchGuideBtn: "คู่มืออัปโหลด",
    onboardTitle: "เริ่มต้นขายง่ายๆ ใน 3 ขั้นตอน",
    onboardSteps: [
      {
        num: "1",
        title: "ถ่ายรูปหรืออัปโหลดชั้นวาง (ฟรี)",
        desc: "ถ่ายจากมือถือหรืออัปโหลดทีละหลายภาพ AI จะตัดแยกทุกสินค้า อ่านป้ายราคา และดึงภาพสตูดิโอจากเว็บอัตโนมัติ",
      },
      {
        num: "2",
        title: "ตั้งกำไรหรือส่วนลดทั้งชั้น (±%)",
        desc: "ปรับราคาสินค้าทั้งหมดในคลิกเดียว (เช่น +35% หรือ -15%) พร้อมคำอธิบายสินค้าที่เขียนให้อัตโนมัติ",
      },
      {
        num: "3",
        title: "ลงขายทันทีในคลิกเดียว",
        desc: "ยังไม่มีร้าน? ใช้หน้าร้านสำเร็จรูปในตัว (/s/ชื่อร้าน) ฟรี หรือส่งออก CSV ไป Shopee / Lazada / TikTok / Shopify",
      },
    ],
    btnOpenInstant: "เปิดหน้าร้านของฉัน",
    btnOpenGuide: "ดูคู่มือเปิดร้าน & อัปโหลด",
    settingsTitle: "ตั้งค่าทั่วไป",
    logoutTitle: "ออกจากระบบ / เปลี่ยนบัญชี Gmail",
    loadError: "เกิดข้อผิดพลาดในการโหลดข้อมูล",
    publishError: "อัปโหลดสินค้าอัตโนมัติไม่สำเร็จ",
    exportError: "ส่งออกไฟล์ไม่สำเร็จ",
    deletedSourcePhoto: "ลบภาพต้นฉบับออกจากเซิร์ฟเวอร์แล้ว — สินค้าทั้งหมดยังอยู่ครบปลอดภัย!",
    deletedScan: "ลบการสแกนและภาพที่เกี่ยวข้องทั้งหมดถาวรแล้ว",
    unlimitedFreeBadge: "∞ แพ็กเกจพรีเมียมไม่จำกัด — ส่งออกและอัปโหลดฟรีทั้งหมด",
    nextStepHeader: "สินค้าของคุณพร้อมขายแล้ว! ขั้นตอนต่อไปเลือกวิธีขายได้เลย",
    step1Ready: (n: number) => `พร้อมแล้ว ${n} รายการ พร้อมภาพทางการจากเว็บและคำอธิบายสินค้า`,
    step2Label: "1. ตั้งกำไรทั้งร้านในคลิกเดียว",
    step3Label: "2. เลือกช่องทางลงขายทันที",
    sellInstantCta: "สร้างแคตตาล็อกแชร์แชท (LINE / DM)",
    sellInstantSub: "แชร์ลิงก์แคตตาล็อกให้ลูกค้าทักแชท/รับเอง ไม่ต้องตั้งค่าระบบขนส่ง",
    sellExternalCta: "อัปโหลดขึ้นแพลตฟอร์ม / ดาวน์โหลด CSV",
    sellExternalSub: "แนะนำ: Shopee, Lazada, TikTok, Shopify, eBay, Amazon (มีระบบขนส่ง ชำระเงิน และคืนสินค้าครบ)",
    morePricing: "ตั้งค่าราคาและอัตราแลกเปลี่ยนเพิ่มเติม",
    hidePricing: "ซ่อนการตั้งค่าราคาเพิ่มเติม",
    tabScan: "สแกน",
    tabCatalog: "แคตตาล็อก",
    tabShop: "ร้านของฉัน",
    tabSell: "วิธีลงขาย",
  },
  he: {
    navMaster: "קטלוג מאוחד",
    navMyStore: "החנות וההזמנות שלי",
    navGuide: "איך מעלים ומוכרים?",
    close: "סגור",
    scanningTitle: "ה-AI מנתח את תמונת המדף בחשבון שלך...",
    scanningStageSingle: (name: string) =>
      `מזהה מוצרים, קורא תוויות מחיר ושולף תמונות קטלוג מקצועיות מהרשת (${name})...`,
    scanningStageBatch: (i: number, total: number, name: string) =>
      `סורק תמונה ${i} מתוך ${total}: ${name}...`,
    pricingExactToast: "כל המחירים עודכנו למחיר המדויק שמופיע בתמונה (0%).",
    pricingUpToast: (p: number) => `כל המחירים בקטלוג הועלו ב-+${p}% ביחס למחיר בתמונה.`,
    pricingDownToast: (p: number) => `כל המחירים בקטלוג הוזלו ב--${p}% ביחס למחיר בתמונה.`,
    enrichedToast: "הקטלוג הועשר בפרטים ותמונות מקצועיות מהרשת!",
    connectFirstErr: (plat: string) =>
      `הזן קודם את פרטי החיבור של ${plat} בחלון שנפתח — או השתמש בייצוא CSV / בחנות המובנית ללא צורך ב-API!`,
    noFilterMatch: "לא נמצאו מוצרים התואמים לסינון.",
    exportTips: {
      shopify: "קובץ Shopify CSV ירד! הצעד הבא: ב-Shopify Admin ← Products ← Import והעלה את הקובץ.",
      woocommerce: "קובץ WooCommerce CSV ירד! הצעד הבא: ב-WordPress ← Products ← Import והעלה את הקובץ.",
      ebay: "קובץ eBay US CSV ירד! הצעד הבא: ב-eBay Seller Hub ← Reports ← Uploads והעלה את הקובץ.",
      amazon: "קובץ Amazon CSV ירד! הצעד הבא: ב-Amazon Seller Central ← Add Products via Upload.",
      shopee: "קובץ Shopee / Lazada CSV ירד! הצעד הבא: ב-Seller Centre ← Mass Upload והעלה את הקובץ.",
      excel: "קובץ ה-Excel ירד בהצלחה! מוכן לפתיחה ב-Excel או ב-Google Sheets.",
    },
    connectShopifyBtn: "חבר Shopify API",
    publishShopifyBtn: "העלה ל-Shopify",
    connectWooBtn: "חבר WooCommerce",
    publishWooBtn: "העלה ל-WooCommerce",
    connectWebhookBtn: "חבר TikTok / Webhook",
    sendWebhookBtn: (lbl: string) => `שלח ל-${lbl}`,
    launchGuideBtn: "מדריך העלאה לחנות",
    onboardTitle: "איך עובדים עם ShelfDrop AI ב-3 שלבים פשוטים",
    onboardSteps: [
      {
        num: "1",
        title: "מצלמים או מעלים תמונת מדף (חינם)",
        desc: "צלם מהטלפון או העלה עד 10 תמונות יחד. ה-AI מפריד כל מוצר, קורא מחיר מהתווית ושולף תמונות קטלוג מקצועיות.",
      },
      {
        num: "2",
        title: "קובעים אחוז רווח או הנחה (±%)",
        desc: "מעלים או מורידים את כל המחירים יחד בלחיצה אחת (למשל +35% רווח) ועורכים כותרות ותיאורים אוטומטיים.",
      },
      {
        num: "3",
        title: "מוכרים ומעלים בלחיצה",
        desc: "אין לך חנות? פתח את החנות המובנית (/s/your-shop) ב-60 שניות. יש חנות? העלה אוטומטית ב-API או בקובץ CSV מוכן.",
      },
    ],
    btnOpenInstant: "פתח את החנות המובנית שלי",
    btnOpenGuide: "מדריך מלא לחיבור חנויות והעלאה",
    settingsTitle: "הגדרות כלליות",
    logoutTitle: "התנתק והחלף חשבון Gmail",
    loadError: "שגיאה בטעינת המערכת",
    publishError: "שגיאה בהעלאה אוטומטית",
    exportError: "שגיאה בייצוא הקובץ",
    deletedSourcePhoto: "תמונת המקור נמחקה מהשרת לצמיתות — כל המוצרים והתמונות הרשמיות נשמרו!",
    deletedScan: "הסריקה וכל התמונות שלה נמחקו לצמיתות.",
    unlimitedFreeBadge: "∞ מנוי פרמיום ללא הגבלה — ייצוא והעלאה חינם",
    nextStepHeader: "המוצרים מוכנים למכירה! מה הצעד הבא שלך?",
    step1Ready: (n: number) => `${n} מוצרים מוכנים עם תמונות רשמיות מהרשת ותיאור מקצועי`,
    step2Label: "1. קבע רווח לכל המוצרים בלחיצה",
    step3Label: "2. בחר איך למכור עכשיו",
    sellInstantCta: "קטלוג מהיר לשיתוף (WhatsApp / LINE)",
    sellInstantSub: "קישור קטלוג לבקשות הזמנה ואיסוף/צ׳אט — בלי מערכת משלוחים",
    sellExternalCta: "העלה לפלטפורמת מכירה / הורד CSV",
    sellExternalSub: "מומלץ: Shopify, Shopee, Lazada, TikTok, eBay, Amazon (הפלטפורמה מטפלת במשלוחים, סליקה והחזרות)",
    morePricing: "אפשרויות תמחור ומטבע מתקדמות",
    hidePricing: "הסתר אפשרויות תמחור",
    tabScan: "סריקה",
    tabCatalog: "קטלוג",
    tabShop: "החנות שלי",
    tabSell: "איך מוכרים",
  },
} as const;

export default function App() {
  const { lang, t } = useI18n();
  const ux = UX_COPY[lang];
  // Auth & Landing state
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [showAuthScreen, setShowAuthScreen] = useState(false);
  const [publicMode, setPublicMode] = useState(false);
  const [publicInstantSlug, setPublicInstantSlug] = useState<string | null>(null);

  const [view, setView] = useState<AppView>("workspace");
  const [isMasterCatalog, setIsMasterCatalog] = useState(false);
  const [newOrdersCount, setNewOrdersCount] = useState(0);
  const [scans, setScans] = useState<ScanSummary[]>([]);
  const [activeScan, setActiveScan] = useState<ScanRecord | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationsView | null>(null);
  const [wallet, setWallet] = useState<WalletStatus | null>(null);

  const [scanning, setScanning] = useState(false);
  const [scanStageText, setScanStageText] = useState("");
  const [batchJobs, setBatchJobs] = useState<
    { name: string; status: "queued" | "scanning" | "done" | "err"; count?: number; error?: string }[]
  >([]);
  const [enrichingAll, setEnrichingAll] = useState(false);
  const [enrichingIds, setEnrichingIds] = useState<Record<string, boolean>>({});
  const [studioGenIds, setStudioGenIds] = useState<Record<string, boolean>>({});
  const [applyingMarketPrice, setApplyingMarketPrice] = useState(false);
  const [publishingPlatform, setPublishingPlatform] = useState<string | null>(null);
  const [exportingFmt, setExportingFmt] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [hoveredProductId, setHoveredProductId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [storefrontProduct, setStorefrontProduct] = useState<ProductItem | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showIntegrations, setShowIntegrations] = useState(false);
  const [showBilling, setShowBilling] = useState(false);
  const [showLaunchGuide, setShowLaunchGuide] = useState(false);
  const [billingShortfall, setBillingShortfall] = useState<string | null>(null);

  // Filters & bulk ±% pricing controls
  const [searchTerm, setSearchTerm] = useState("");
  const [rowFilter, setRowFilter] = useState<number | "all">("all");
  const [catFilter, setCatFilter] = useState<string>("__ALL__");
  const [exchangeDraft, setExchangeDraft] = useState<string>("0.11");
  const [adjustDraft, setAdjustDraft] = useState<number>(25);
  const [roundingDraft, setRoundingDraft] = useState<RoundingMode>("whole");
  const [applyingPricing, setApplyingPricing] = useState(false);
  const [showAdvancedPricing, setShowAdvancedPricing] = useState(false);
  const [showSellPanel, setShowSellPanel] = useState(true);
  const [exportRegion, setExportRegion] = useState<"us" | "th">("us");
  const [numberTitlesExport, setNumberTitlesExport] = useState(false);
  const [csvHelperFormat, setCsvHelperFormat] = useState<ExportCsvFormat | null>(null);
  const [interruptedPhotos, setInterruptedPhotos] = useState<QueuedPhotoItem[]>([]);
  const [handoffState, setHandoffState] = useState<HandoffState | null>(null);
  const [savingHandoff, setSavingHandoff] = useState(false);
  const [uploadMode, setUploadMode] = useState<"shelf" | "divider">("shelf");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkSuffix, setBulkSuffix] = useState("");
  const [batchBusy, setBatchBusy] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [zoomedImage, setZoomedImage] = useState<{ url: string; title: string } | null>(null);
  const [failedFiles, setFailedFiles] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const syncPricingDrafts = (scan: ScanRecord) => {
    setExchangeDraft(String(scan.exchange_rate));
    setAdjustDraft(scan.markup_percent);
    setRoundingDraft(scan.rounding_mode || "whole");
  };

  const refreshWallet = async () => {
    const w = await api.getWallet();
    setWallet(w);
  };

  const loadUserWorkspace = async () => {
    const [setRes, intRes, scansRes, walRes, storeRes] = await Promise.all([
      api.getSettings(),
      api.getIntegrations(),
      api.listScans(),
      api.getWallet(),
      api.getMyStore().catch(() => null),
    ]);
    setSettings(setRes);
    setHandoffState(setRes.handoff_state ?? null);
    setIntegrations(intRes);
    setScans(scansRes.scans);
    setWallet(walRes);
    if (storeRes) setNewOrdersCount(storeRes.new_orders_count);
    loadInterruptedBatch()
      .then((pending) => setInterruptedPhotos(pending))
      .catch(() => {});

    if (scansRes.scans.length > 0) {
      const latest = await api.getScan(scansRes.scans[0].id);
      setActiveScan(latest);
      setIsMasterCatalog(false);
      syncPricingDrafts(latest);
    } else {
      setActiveScan(null);
      setIsMasterCatalog(false);
    }
  };

  const openMasterCatalog = async () => {
    setStatusBanner(null);
    const master = await api.getMasterCatalog();
    setActiveScan(master);
    setIsMasterCatalog(true);
    syncPricingDrafts(master);
    setView("workspace");
    setRowFilter("all");
    setCatFilter("__ALL__");
    setSearchTerm("");
  };

  useEffect(() => {
    const boot = async () => {
      try {
        const path = window.location.pathname;
        if (path.startsWith("/s/")) {
          const slug = path.replace("/s/", "").split("/")[0];
          setPublicInstantSlug(slug);
          setPublicMode(true);
          setAuthChecked(true);
          return;
        }
        if (path.startsWith("/p/")) {
          const pid = path.replace("/p/", "").split("/")[0];
          const res = await api.getPublicProduct(pid);
          setActiveScan(res.scan);
          setStorefrontProduct(res.product);
          setPublicMode(true);
          setView("storefront");
          setAuthChecked(true);
          return;
        }
        if (path.startsWith("/store/")) {
          const sid = path.replace("/store/", "").split("/")[0];
          const scanData = await api.getPublicStore(sid);
          setActiveScan(scanData);
          setPublicMode(true);
          setView("storefront");
          setAuthChecked(true);
          return;
        }
        if (path === "/login") {
          setShowAuthScreen(true);
        }

        const me = await api.getMe();
        if (me.authenticated && me.user) {
          setUser(me.user);
          await loadUserWorkspace();
          if (window.location.search.includes("shopify_connected=1")) {
            setStatusBanner({
              kind: "ok",
              text: "Shopify connected via 1-Click OAuth! You can now auto-publish directly to your Shopify store.",
            });
            window.history.replaceState({}, "", "/");
          } else if (window.location.search.includes("shopee_connected=1")) {
            setStatusBanner({
              kind: "ok",
              text: "Shopee connected via 1-Click OAuth! You can now auto-publish directly to Shopee.",
            });
            window.history.replaceState({}, "", "/");
          } else if (window.location.search.includes("tiktok_connected=1")) {
            setStatusBanner({
              kind: "ok",
              text: "TikTok Shop connected via 1-Click OAuth! You can now auto-publish directly to TikTok Shop.",
            });
            window.history.replaceState({}, "", "/");
          }
        }
      } catch (err) {
        setStatusBanner({
          kind: "err",
          text: err instanceof Error ? err.message : ux.loadError,
        });
      } finally {
        setAuthChecked(true);
      }
    };
    boot();
  }, []);

  const handleAuthenticated = async (loggedInUser: UserProfile) => {
    setUser(loggedInUser);
    setShowAuthScreen(false);
    setStatusBanner(null);
    window.history.pushState({}, "", "/");
    await loadUserWorkspace();
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setActiveScan(null);
    setScans([]);
    setIntegrations(null);
    setSettings(null);
    setWallet(null);
    setShowAuthScreen(false);
    setView("workspace");
    window.history.pushState({}, "", "/");
  };

  const refreshScanList = async () => {
    const res = await api.listScans();
    setScans(res.scans);
  };

  const loadScan = async (scanId: string) => {
    setStatusBanner(null);
    const data = await api.getScan(scanId);
    setActiveScan(data);
    setIsMasterCatalog(false);
    syncPricingDrafts(data);
    setRowFilter("all");
    setCatFilter("__ALL__");
    setSearchTerm("");
    setStorefrontProduct(null);
  };

  const handleUploadFiles = async (fileList: FileList | File[], fromRecovery = false) => {
    const rawFiles = Array.from(fileList).filter(
      (f) => f.type.startsWith("image/") || /\.(jpg|jpeg|png|webp|heic|heif)$/i.test(f.name)
    );
    if (rawFiles.length === 0) return;

    setScanning(true);
    setStatusBanner(null);
    setBatchJobs(rawFiles.map((f) => ({ name: f.name, status: "queued" })));

    await acquireScreenWakeLock();

    // Step 1: Client-side HEIC conversion, EXIF rotation fix & resize (<1MB JPEG) + IndexedDB persistence
    const preparedQueue: { id: string; file: File }[] = [];
    for (let i = 0; i < rawFiles.length; i++) {
      setScanStageText(
        lang === "he"
          ? `מכין ומכווץ תמונה ${i + 1}/${rawFiles.length} (${rawFiles[i].name})...`
          : lang === "th"
          ? `กำลังเตรียมและย่อรูปภาพ ${i + 1}/${rawFiles.length} (${rawFiles[i].name})...`
          : `Preparing & optimizing photo ${i + 1}/${rawFiles.length} (${rawFiles[i].name})...`
      );
      const prep = fromRecovery ? { file: rawFiles[i] } : await prepareImageForUpload(rawFiles[i]);
      preparedQueue.push({ id: `q_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`, file: prep.file });
    }

    await persistBatchQueue(preparedQueue);
    setInterruptedPhotos([]);
    setFailedFiles([]);

    // Mode B: Multi-Angle Divider Batch Mode (blank divider photos separate individual multi-angle items)
    if (uploadMode === "divider") {
      try {
        setScanStageText(
          lang === "he"
            ? `ממיין ${preparedQueue.length} תמונות לפי מפרידים וקורא זוויות מרובות...`
            : lang === "th"
            ? `กำลังแยกกลุ่ม ${preparedQueue.length} รูปตามภาพคั่นและอ่านหลายมุม...`
            : `Sorting ${preparedQueue.length} photos by dividers & reading multi-angle items...`
        );
        const res = await api.uploadDividerBatch(
          preparedQueue.map((q) => q.file),
          true,
          lang,
          true
        );
        await clearBatchQueue();
        await refreshScanList();
        setActiveScan(res.scan);
        setIsMasterCatalog(false);
        syncPricingDrafts(res.scan);
        setSelectedIds([]);
        setView("workspace");
        setStatusBanner({
          kind: "ok",
          text:
            lang === "he"
              ? `נוצרו ${res.items_created} מוצרים מרובי-זוויות (${res.dividers_removed} תמונות מפריד הוסרו אוטומטית).`
              : lang === "th"
              ? `สร้างสินค้าหลายมุมแล้ว ${res.items_created} รายการ (ลบภาพคั่นออก ${res.dividers_removed} รูป)`
              : `Created ${res.items_created} multi-angle items (${res.dividers_removed} divider photos removed automatically).`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Divider batch failed";
        setStatusBanner({ kind: "err", text: msg });
      } finally {
        await releaseScreenWakeLock();
        setScanning(false);
        setScanStageText("");
        setTimeout(() => setBatchJobs([]), 2000);
      }
      return;
    }

    setScanStageText(
      preparedQueue.length > 1
        ? ux.scanningStageBatch(1, preparedQueue.length, preparedQueue[0].file.name)
        : ux.scanningStageSingle(preparedQueue[0].file.name)
    );

    const CONCURRENCY = Math.min(3, preparedQueue.length);
    let nextIdx = 0;
    let completedCount = 0;
    let firstScanShown = false;
    let lastCompletedScan: ScanRecord | null = null;
    const errors: string[] = [];

    const runWorker = async () => {
      while (nextIdx < preparedQueue.length) {
        const idx = nextIdx++;
        const item = preparedQueue[idx];
        const f = item.file;
        setBatchJobs((prev) =>
          prev.map((j, i) => (i === idx ? { ...j, status: "scanning" } : j))
        );
        try {
          const scanned = await api.uploadShelf(f, true, lang, true);
          await removeBatchQueueItem(item.id);
          lastCompletedScan = scanned;
          completedCount += 1;
          setBatchJobs((prev) =>
            prev.map((j, i) =>
              i === idx ? { ...j, status: "done", count: scanned.product_count } : j
            )
          );
          setScanStageText(
            preparedQueue.length > 1
              ? ux.scanningStageBatch(completedCount, preparedQueue.length, f.name)
              : ux.scanningStageSingle(f.name)
          );
          if (!firstScanShown) {
            firstScanShown = true;
            setActiveScan(scanned);
            setIsMasterCatalog(false);
            syncPricingDrafts(scanned);
            setView("workspace");
          }
          refreshScanList().catch(() => {});
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Scan failed";
          errors.push(`${f.name}: ${msg}`);
          setBatchJobs((prev) =>
            prev.map((j, i) => (i === idx ? { ...j, status: "err", error: msg } : j))
          );
        }
      }
    };

    try {
      await Promise.all(Array.from({ length: CONCURRENCY }, () => runWorker()));
      await refreshScanList();
      if (errors.length === 0) {
        await clearBatchQueue();
      } else {
        setFailedFiles(errors);
      }
      if (preparedQueue.length > 1 && completedCount > 0) {
        const master = await api.getMasterCatalog();
        setActiveScan(master);
        setIsMasterCatalog(true);
        syncPricingDrafts(master);
        setView("workspace");
        setStatusBanner({
          kind: errors.length > 0 ? "err" : "ok",
          text: `Batch complete (${completedCount}/${preparedQueue.length} photos) — ${master.product_count} products in your Master Catalog.${
            errors.length > 0 ? ` Failed: ${errors[0]}` : ""
          }`,
        });
      } else if (lastCompletedScan) {
        setActiveScan(lastCompletedScan);
        setIsMasterCatalog(false);
        syncPricingDrafts(lastCompletedScan);
        setView("workspace");
      } else if (errors.length > 0) {
        setStatusBanner({ kind: "err", text: errors[0] });
      }
    } finally {
      await releaseScreenWakeLock();
      setScanning(false);
      setScanStageText("");
      setTimeout(() => setBatchJobs([]), 2500);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleReorderProducts = async (orderedIds: string[]) => {
    if (!activeScan) return;
    const idMap = new Map(activeScan.products.map((p) => [p.id, p]));
    const nextProducts = orderedIds
      .map((id) => idMap.get(id))
      .filter((p): p is ProductItem => Boolean(p));
    for (const p of activeScan.products) {
      if (!orderedIds.includes(p.id)) nextProducts.push(p);
    }
    setActiveScan({ ...activeScan, products: nextProducts });
    try {
      const saved = await api.reorderScanProducts(
        isMasterCatalog ? "master" : activeScan.id,
        nextProducts.map((p) => p.id)
      );
      setActiveScan(saved);
    } catch {
      // Keep optimistic state; server will sync on next action
    }
  };

  const handleDropCard = (targetId: string) => {
    if (!activeScan || !draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const ids = activeScan.products.map((p) => p.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) {
      setDraggedId(null);
      return;
    }
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDraggedId(null);
    handleReorderProducts(next);
  };

  const handleMoveCardStep = (id: string, dir: -1 | 1) => {
    if (!activeScan) return;
    const ids = activeScan.products.map((p) => p.id);
    const idx = ids.indexOf(id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    const next = [...ids];
    [next[idx], next[target]] = [next[target], next[idx]];
    handleReorderProducts(next);
  };

  const handleBatchEdit = async (opts: {
    title_suffix?: string;
    published?: boolean;
    delete?: boolean;
  }) => {
    if (!activeScan || selectedIds.length === 0) return;
    if (opts.delete) {
      const ok = window.confirm(
        lang === "he"
          ? `למחוק ${selectedIds.length} מוצרים נבחרים?`
          : lang === "th"
          ? `ลบสินค้าที่เลือก ${selectedIds.length} รายการใช่ไหม?`
          : `Delete ${selectedIds.length} selected items?`
      );
      if (!ok) return;
    }
    setBatchBusy(true);
    try {
      const res = await api.batchEditProducts(isMasterCatalog ? "master" : activeScan.id, {
        product_ids: selectedIds,
        ...opts,
      });
      setActiveScan(res.scan);
      if (opts.delete) setSelectedIds([]);
      if (opts.title_suffix) setBulkSuffix("");
      setStatusBanner({
        kind: "ok",
        text:
          lang === "he"
            ? `עודכנו ${res.affected_count} מוצרים נבחרים.`
            : lang === "th"
            ? `อัปเดตสินค้าที่เลือกแล้ว ${res.affected_count} รายการ`
            : `Updated ${res.affected_count} selected items.`,
      });
    } finally {
      setBatchBusy(false);
    }
  };

  const handleSaveHandoff = async () => {
    if (!activeScan) return;
    setSavingHandoff(true);
    try {
      const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      const res = await api.saveHandoff({
        scan_id: isMasterCatalog ? "master" : activeScan.id,
        filename: activeScan.filename,
        product_count: activeScan.products.length,
        device_label: isMobile ? "Phone" : "Desktop",
      });
      setHandoffState(res.handoff);
      setStatusBanner({
        kind: "ok",
        text:
          lang === "he"
            ? "הסשן נשמר לענן. פתח את shelfdropai.xyz במחשב והקלק על 'המשך מהטלפון' כדי לערוך ולייצא."
            : lang === "th"
            ? "บันทึกเซสชันขึ้นคลาวด์แล้ว เปิด shelfdropai.xyz บนคอมพิวเตอร์แล้วกด 'ทำต่อจากมือถือ'"
            : "Session synced to cloud. Open shelfdropai.xyz on your computer to continue editing and exporting.",
      });
    } finally {
      setSavingHandoff(false);
    }
  };

  const handleResumeHandoff = async () => {
    if (!handoffState) return;
    try {
      if (handoffState.scan_id === "master") {
        await openMasterCatalog();
      } else {
        await loadScan(handoffState.scan_id);
        setView("workspace");
      }
      await api.clearHandoff();
      setHandoffState(null);
    } catch {
      await api.clearHandoff().catch(() => {});
      setHandoffState(null);
    }
  };

  const applyBulkPricing = async (
    nextPercent = adjustDraft,
    nextExchange?: number,
    nextRounding = roundingDraft,
    sameCurrencyMode = false
  ) => {
    if (!activeScan) return;
    setApplyingPricing(true);
    try {
      const rate =
        nextExchange !== undefined
          ? nextExchange
          : parseFloat(exchangeDraft) || activeScan.exchange_rate;
      const payload = {
        exchange_rate: rate,
        markup_percent: nextPercent,
        rounding_mode: nextRounding,
        sell_currency: sameCurrencyMode ? activeScan.shelf_currency : undefined,
      };
      const updated = isMasterCatalog
        ? await api.updateMasterPricing(payload)
        : await api.updateScanPricing(activeScan.id, payload);
      setActiveScan(updated);
      syncPricingDrafts(updated);
      setStatusBanner({
        kind: "ok",
        text:
          nextPercent === 0
            ? ux.pricingExactToast
            : nextPercent > 0
            ? ux.pricingUpToast(nextPercent)
            : ux.pricingDownToast(Math.abs(nextPercent)),
      });
    } finally {
      setApplyingPricing(false);
    }
  };

  const handleEnrichAll = async () => {
    if (!activeScan) return;
    setEnrichingAll(true);
    try {
      const updated = await api.enrichAll(activeScan.id, 30, lang);
      setActiveScan(updated);
      setStatusBanner({
        kind: "ok",
        text: ux.enrichedToast,
      });
    } finally {
      setEnrichingAll(false);
    }
  };

  const handlePriceByMarket = async (offsetPercent = -5) => {
    if (!activeScan) return;
    setApplyingMarketPrice(true);
    try {
      const updated = isMasterCatalog
        ? await api.priceMasterByMarket(offsetPercent, roundingDraft)
        : await api.priceScanByMarket(activeScan.id, offsetPercent, roundingDraft);
      setActiveScan(updated);
      setStatusBanner({
        kind: "ok",
        text:
          lang === "he"
            ? `המחירים עודכנו אוטומטית ל-${Math.abs(offsetPercent)}% מתחת למחיר הממוצע ברשת (Google Shopping)!`
            : lang === "th"
            ? `ปรับราคาสินค้าให้ถูกกว่าคู่แข่งออนไลน์ ${Math.abs(offsetPercent)}% อัตโนมัติแล้ว!`
            : `Prices updated to ${Math.abs(offsetPercent)}% below live Google Shopping market averages!`,
      });
    } finally {
      setApplyingMarketPrice(false);
    }
  };

  const handleCreditError = (err: unknown): boolean => {
    if (err instanceof ApiError && err.status === 402) {
      setBillingShortfall(err.message);
      setShowBilling(true);
      return true;
    }
    return false;
  };

  const handlePublishPlatform = async (
    platform: "shopify" | "woocommerce" | "shopee" | "tiktok" | "webhook"
  ) => {
    if (!activeScan || !integrations) return;
    const isReady =
      (platform === "shopify" && integrations.shopify_ready) ||
      (platform === "woocommerce" && integrations.woo_ready) ||
      (platform === "shopee" && integrations.shopee_ready) ||
      (platform === "tiktok" && integrations.tiktok_ready) ||
      (platform === "webhook" && integrations.webhook_ready);

    if (!isReady) {
      setShowIntegrations(true);
      setStatusBanner({
        kind: "err",
        text: ux.connectFirstErr(platform),
      });
      return;
    }

    setPublishingPlatform(platform);
    setStatusBanner(null);
    try {
      const resp = isMasterCatalog
        ? await api.publishMasterCatalog(platform)
        : await api.publishScan(activeScan.id, platform);
      const result = resp.result;
      const updatedRec = "catalog" in resp ? resp.catalog : resp.scan;
      setActiveScan(updatedRec);
      await refreshWallet();
      if (result.ok) {
        setStatusBanner({
          kind: "ok",
          text: `Published to ${platform}: ${result.published_count} products uploaded${
            result.failed_count > 0 ? ` (${result.failed_count} failed)` : ""
          }.`,
        });
      } else {
        setStatusBanner({
          kind: "err",
          text: `Publish to ${platform} failed: ${result.error || result.errors?.[0] || "Error"}`,
        });
      }
    } catch (err) {
      if (!handleCreditError(err)) {
        setStatusBanner({
          kind: "err",
          text: err instanceof Error ? err.message : ux.publishError,
        });
      }
    } finally {
      setPublishingPlatform(null);
    }
  };

  const handleExportDownload = async (fmt: ExportCsvFormat) => {
    if (!activeScan) return;
    setExportingFmt(fmt);
    setStatusBanner(null);
    try {
      if (isMasterCatalog) {
        await api.downloadMasterExport(fmt, numberTitlesExport);
      } else {
        await api.downloadExport(activeScan.id, fmt, numberTitlesExport);
      }
      setActiveScan((prev) => (prev ? { ...prev, export_unlocked: true } : prev));
      await refreshWallet();
      setCsvHelperFormat(fmt);
    } catch (err) {
      if (!handleCreditError(err)) {
        setStatusBanner({
          kind: "err",
          text: err instanceof Error ? err.message : ux.exportError,
        });
      }
    } finally {
      setExportingFmt(null);
    }
  };

  const replaceProductInState = (updated: ProductItem) => {
    setActiveScan((prev) =>
      prev
        ? {
            ...prev,
            products: prev.products.map((p) => (p.id === updated.id ? updated : p)),
          }
        : prev
    );
  };

  const handleEnrichSingle = async (product: ProductItem) => {
    setEnrichingIds((prev) => ({ ...prev, [product.id]: true }));
    try {
      const updated = await api.enrichProduct(product.id, undefined, lang);
      replaceProductInState(updated);
    } finally {
      setEnrichingIds((prev) => ({ ...prev, [product.id]: false }));
    }
  };

  const handleGenerateStudioPackshot = async (product: ProductItem) => {
    setStudioGenIds((prev) => ({ ...prev, [product.id]: true }));
    try {
      const updated = await api.generateStudioPackshot(product.id);
      replaceProductInState(updated);
      setStatusBanner({
        kind: "ok",
        text:
          lang === "he"
            ? `נוצרה תמונת סטודיו לבנה נקייה (AI) עבור ${product.title}!`
            : lang === "th"
            ? `สร้างภาพสตูดิโอพื้นหลังขาว AI สำหรับ ${product.title} เรียบร้อยแล้ว!`
            : `Generated clean white-background AI Studio Packshot for ${product.title}!`,
      });
    } catch (err) {
      setStatusBanner({
        kind: "err",
        text: err instanceof Error ? err.message : "Failed to generate studio packshot",
      });
    } finally {
      setStudioGenIds((prev) => ({ ...prev, [product.id]: false }));
    }
  };

  const handleSwitchImageMode = async (product: ProductItem, mode: ImageMode) => {
    const updated = await api.updateProduct(product.id, { selected_image_mode: mode });
    replaceProductInState(updated);
  };

  const handleSelectWebImage = async (product: ProductItem, url: string) => {
    const updated = await api.updateProduct(product.id, {
      web_image_url: url,
      selected_image_mode: "web",
    });
    replaceProductInState(updated);
  };

  const handleTogglePublish = async (product: ProductItem) => {
    const updated = await api.updateProduct(product.id, { published: !product.published });
    replaceProductInState(updated);
  };

  const handleDeleteSourcePhoto = async () => {
    if (!activeScan || isMasterCatalog) return;
    const updated = await api.deleteScanSourceImage(activeScan.id);
    setActiveScan(updated);
    setStatusBanner({
      kind: "ok",
      text: ux.deletedSourcePhoto,
    });
  };

  const handleDeleteEntireScan = async (scanId: string) => {
    await api.deleteScan(scanId);
    const res = await api.listScans();
    setScans(res.scans);
    if (activeScan?.id === scanId) {
      if (res.scans.length > 0) {
        await loadScan(res.scans[0].id);
      } else {
        setActiveScan(null);
      }
    }
    setStatusBanner({ kind: "ok", text: ux.deletedScan });
  };

  const handleDeleteProduct = async (product: ProductItem) => {
    await api.deleteProduct(product.id);
    setActiveScan((prev) =>
      prev
        ? {
            ...prev,
            product_count: prev.products.length - 1,
            products: prev.products.filter((p) => p.id !== product.id),
          }
        : prev
    );
  };

  const openSharePage = (product: ProductItem) => {
    setEditingProduct(null);
    setStorefrontProduct(product);
    setView("storefront");
    window.history.pushState({}, "", `/p/${product.id}`);
  };

  const rowsAvailable = useMemo(() => {
    if (!activeScan) return [];
    return Array.from(new Set(activeScan.products.map((p) => p.shelf_row))).sort((a, b) => a - b);
  }, [activeScan]);

  const categoriesAvailable = useMemo(() => {
    if (!activeScan) return ["__ALL__"];
    return ["__ALL__", ...Array.from(new Set(activeScan.products.map((p) => p.category)))];
  }, [activeScan]);

  const filteredProducts = useMemo(() => {
    if (!activeScan) return [];
    const q = searchTerm.trim().toLowerCase();
    return activeScan.products.filter((p) => {
      if (rowFilter !== "all" && p.shelf_row !== rowFilter) return false;
      if (catFilter !== "__ALL__" && p.category !== catFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.brand} ${p.variant} ${p.category} ${p.ocr_raw_text}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeScan, rowFilter, catFilter, searchTerm]);

  const activePublishedCount = useMemo(
    () => (activeScan ? activeScan.products.filter((p) => p.published).length : 0),
    [activeScan]
  );

  const connectedApisCount = useMemo(() => {
    if (!integrations) return 0;
    return [
      integrations.shopify_ready,
      integrations.woo_ready,
      integrations.shopee_ready,
      integrations.tiktok_ready,
      integrations.webhook_ready,
      integrations.has_gemini_key,
      integrations.has_serpapi_key,
      integrations.has_google_cse_key,
    ].filter(Boolean).length;
  }, [integrations]);

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6]">
        <Loader2 className="w-7 h-7 animate-spin text-[#111315]" />
      </div>
    );
  }

  // Public Unified Instant Storefront (/s/:slug)
  if (publicMode && publicInstantSlug) {
    return <InstantStorefront slug={publicInstantSlug} />;
  }

  // Public read-only storefront/product page
  if (publicMode && activeScan) {
    return (
      <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
        <div className="max-w-5xl mx-auto">
          <StorefrontView
            scan={activeScan}
            focusedProduct={storefrontProduct}
            onSelectProduct={(p) => {
              setStorefrontProduct(p);
              window.history.pushState({}, "", p ? `/p/${p.id}` : `/store/${activeScan.id}`);
            }}
            onBackToStudio={() => {
              window.location.href = "/";
            }}
          />
        </div>
      </div>
    );
  }

  // Unauthenticated visitor: Marketing Landing Page + compact floating Login Modal overlay
  if (!user) {
    return (
      <>
        <LandingPage
          onStartAuth={() => {
            setShowAuthScreen(true);
            window.history.pushState({}, "", "/login");
          }}
        />
        {showAuthScreen && (
          <LoginView
            onAuthenticated={handleAuthenticated}
            onBackToLanding={() => {
              setShowAuthScreen(false);
              window.history.pushState({}, "", "/");
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#111315] pb-24 md:pb-0">
      {/* Hidden file inputs: Multi-Photo Batch Upload (10+ at once) + Direct Mobile Rear Camera */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleUploadFiles(e.target.files);
          }
          e.target.value = "";
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleUploadFiles(e.target.files);
          }
          e.target.value = "";
        }}
      />

      {/* Top Navbar — Quiet Merchandising Studio Chrome */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/92 backdrop-blur-md border-b border-[#111315]/10">
        <div className="max-w-[1520px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              onClick={() => {
                setView("workspace");
                setStorefrontProduct(null);
                window.history.pushState({}, "", "/");
              }}
              className="flex items-center gap-2.5 cursor-pointer shrink-0"
            >
              <div className="w-8 h-8 rounded-[10px] bg-[#111315] text-white flex items-center justify-center">
                <Camera className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <div>
                <div className="font-semibold text-base text-[#111315] leading-none">
                  ShelfDrop <span className="text-[#78808A] font-medium">AI</span>
                </div>
                <div className="text-[11px] text-[#78808A] mt-0.5 hidden sm:block">
                  {t.brandSub}
                </div>
              </div>
            </div>

            <nav className="hidden lg:flex items-center gap-1 mx-2 bg-[#F3F2EE] p-1 rounded-[10px] border border-[#111315]/10">
              <button
                onClick={() => {
                  setView("workspace");
                  setStorefrontProduct(null);
                  window.history.pushState({}, "", "/");
                }}
                className={`px-3 py-1.5 rounded-[8px] text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  view === "workspace" && !isMasterCatalog
                    ? "bg-white text-[#111315] shadow-sm"
                    : "text-[#4B525A] hover:text-[#111315]"
                }`}
              >
                <Layers className="w-3.5 h-3.5" strokeWidth={1.75} />
                {t.tabStudio}
              </button>
              {scans.length > 0 && (
                <button
                  onClick={openMasterCatalog}
                  className={`px-3 py-1.5 rounded-[8px] text-xs font-medium flex items-center gap-1.5 transition-colors ${
                    view === "workspace" && isMasterCatalog
                      ? "bg-white text-[#111315] shadow-sm"
                      : "text-[#4B525A] hover:text-[#111315]"
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" strokeWidth={1.75} />
                  {ux.navMaster} ({scans.length})
                </button>
              )}
              <button
                onClick={() => {
                  setView("my_store");
                  setStorefrontProduct(null);
                }}
                className={`px-3 py-1.5 rounded-[8px] text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  view === "my_store"
                    ? "bg-white text-[#111315] shadow-sm"
                    : "text-[#4B525A] hover:text-[#111315]"
                }`}
              >
                <Store className="w-3.5 h-3.5" strokeWidth={1.75} />
                {ux.navMyStore}
                {newOrdersCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#15803D] text-white text-[10px] font-mono-num">
                    {newOrdersCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => setShowLaunchGuide(true)}
                className="px-3 py-1.5 rounded-[8px] text-xs font-medium flex items-center gap-1.5 text-[#4B525A] hover:text-[#111315] transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
                {ux.navGuide}
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageSwitcher />

            {/* Desktop Camera & Upload Buttons */}
            <button
              onClick={() => cameraInputRef.current?.click()}
              disabled={scanning}
              className="hidden md:flex px-3.5 py-2 rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white text-xs font-medium items-center gap-1.5 disabled:opacity-60 transition-colors"
            >
              <Smartphone className="w-4 h-4" strokeWidth={1.75} />
              <span>{t.btnCamera}</span>
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={scanning}
              className="hidden md:flex px-3 py-2 rounded-[10px] bg-[#111315] hover:bg-[#26292E] text-white text-xs font-medium items-center gap-1.5 disabled:opacity-60 transition-colors"
            >
              <Upload className="w-4 h-4" strokeWidth={1.75} />
              <span className="hidden lg:inline">{t.btnUpload}</span>
            </button>

            {/* Quiet Credits / Unlimited PRO Pill */}
            {wallet && (
              <button
                onClick={() => {
                  setBillingShortfall(null);
                  setShowBilling(true);
                }}
                className={`px-2.5 sm:px-3 py-2 rounded-[10px] border text-xs font-mono-num font-medium flex items-center gap-1.5 transition-colors shrink-0 ${
                  wallet.plan_name === "unlimited"
                    ? "border-[#111315]/20 bg-[#111315] text-white hover:bg-[#26292E]"
                    : "border-[#111315]/15 bg-white hover:bg-[#F3F2EE] text-[#111315]"
                }`}
                title={t.walletTitle}
              >
                {wallet.plan_name === "unlimited" ? (
                  <span>PRO · ∞</span>
                ) : (
                  <>
                    <Coins className="w-3.5 h-3.5 text-[#78808A]" strokeWidth={1.75} />
                    <span>{wallet.credits_balance}</span>
                    <span className="hidden sm:inline font-sans text-[#4B525A]">{t.btnCredits}</span>
                  </>
                )}
              </button>
            )}

            <button
              onClick={() => setShowIntegrations(true)}
              className="hidden md:flex px-2.5 sm:px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#F3F2EE] text-xs font-medium text-[#111315] items-center gap-1.5 transition-colors"
              title={t.btnApis}
            >
              <Plug className="w-4 h-4 text-[#4B525A]" strokeWidth={1.75} />
              <span className="hidden xl:inline">{t.btnApis}</span>
              <span className="px-1.5 py-0.5 rounded bg-[#F3F2EE] text-[#111315] text-[10px] font-mono-num">
                {connectedApisCount}
              </span>
            </button>

            <button
              onClick={() => setShowSettings(true)}
              className="hidden md:flex p-2 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#F3F2EE] text-[#4B525A] transition-colors"
              title={ux.settingsTitle}
            >
              <Settings className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <div className="flex items-center gap-1 bg-[#F3F2EE] rounded-[10px] px-2 py-1.5 border border-[#111315]/10 shrink-0">
              <User className="w-3.5 h-3.5 text-[#4B525A] shrink-0 hidden sm:block" strokeWidth={1.75} />
              <span
                className="text-xs font-medium text-[#4B525A] max-w-[120px] truncate hidden lg:inline"
                dir="ltr"
                title={user.email}
              >
                {user.email}
              </span>
              <button
                onClick={handleLogout}
                className="p-1 rounded-md hover:bg-red-50 text-[#78808A] hover:text-[#B91C1C] transition-colors"
                title={ux.logoutTitle}
              >
                <LogOut className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1520px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Interrupted Batch Recovery Banner (IndexedDB) */}
        {interruptedPhotos.length > 0 && !scanning && (
          <div className="p-4 rounded-[14px] border border-[#C93D1D]/30 bg-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <RotateCcw className="w-5 h-5 text-[#C93D1D] shrink-0" strokeWidth={1.75} />
              <div className="text-sm text-[#111315]">
                <span className="font-semibold">
                  {lang === "he"
                    ? `נמצאה אצווה שנקטעה (${interruptedPhotos.length} תמונות שמורות)`
                    : lang === "th"
                    ? `พบชุดรูปที่อัปโหลดค้างไว้ (${interruptedPhotos.length} รูป)`
                    : `Interrupted batch found (${interruptedPhotos.length} photos saved)`}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleUploadFiles(queuedItemsToFiles(interruptedPhotos), true)}
                className="min-h-[38px] px-4 rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white text-xs font-medium transition-colors"
              >
                {lang === "he" ? "המשך העלאה" : lang === "th" ? "ทำต่อทันที" : "Resume upload"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await clearBatchQueue();
                  setInterruptedPhotos([]);
                }}
                className="min-h-[38px] px-3 rounded-[10px] border border-[#111315]/15 bg-[#FAF9F6] text-xs font-medium text-[#4B525A]"
              >
                {lang === "he" ? "מחק" : lang === "th" ? "ล้าง" : "Discard"}
              </button>
            </div>
          </div>
        )}

        {/* Phone -> Desktop Handoff Banner */}
        {handoffState && !scanning && (
          <div className="p-4 rounded-[14px] border border-[#111315]/15 bg-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Laptop className="w-5 h-5 text-[#111315] shrink-0" strokeWidth={1.75} />
              <div className="text-sm text-[#111315] truncate">
                <span className="font-semibold">
                  {lang === "he"
                    ? `המשך סשן מ-${handoffState.device_label}`
                    : lang === "th"
                    ? `ทำต่อจาก ${handoffState.device_label}`
                    : `Continue session from ${handoffState.device_label}`}
                </span>{" "}
                <span className="text-[#4B525A]">
                  ({handoffState.filename} · {handoffState.product_count})
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResumeHandoff}
                className="min-h-[38px] px-4 rounded-[10px] bg-[#111315] hover:bg-[#26292E] text-white text-xs font-medium transition-colors"
              >
                {lang === "he" ? "טען סריקה" : lang === "th" ? "เปิดรายการ" : "Open session"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await api.clearHandoff().catch(() => {});
                  setHandoffState(null);
                }}
                className="min-h-[38px] px-3 rounded-[10px] border border-[#111315]/15 bg-[#FAF9F6] text-xs font-medium text-[#4B525A]"
              >
                {ux.close}
              </button>
            </div>
          </div>
        )}

        {statusBanner && (
          <div
            className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 ${
              statusBanner.kind === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            <div className="flex items-center gap-2">
              {statusBanner.kind === "ok" && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>{statusBanner.text}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {failedFiles.length > 0 && statusBanner.kind === "err" && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(failedFiles.join("\n")).catch(() => {});
                  }}
                  className="px-2.5 py-1 rounded-[8px] bg-white border border-rose-200 text-xs font-medium text-rose-800 hover:bg-rose-100"
                >
                  {lang === "he" ? "העתק רשימת כשלים" : lang === "th" ? "คัดลอกรายการที่พลาด" : "Copy failed list"}
                </button>
              )}
              <button onClick={() => setStatusBanner(null)} className="underline shrink-0">
                {ux.close}
              </button>
            </div>
          </div>
        )}

        {scanning && (
          <div className="p-5 rounded-[16px] bg-[#111315] text-white space-y-3 border border-[#111315]">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-[10px] bg-white/10 flex items-center justify-center shrink-0">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-base">{ux.scanningTitle}</div>
                <div className="text-xs sm:text-sm text-white/70 mt-0.5 truncate">{scanStageText}</div>
              </div>
            </div>
            {batchJobs.length > 1 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {batchJobs.map((j, idx) => (
                  <span
                    key={`${j.name}-${idx}`}
                    className={`text-[11px] px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 ${
                      j.status === "done"
                        ? "bg-emerald-500/25 text-emerald-100 border border-emerald-300/30"
                        : j.status === "err"
                        ? "bg-rose-500/30 text-rose-100 border border-rose-300/30"
                        : j.status === "scanning"
                        ? "bg-white/20 text-white border border-white/30"
                        : "bg-white/10 text-indigo-200"
                    }`}
                  >
                    {j.status === "scanning" && <Loader2 className="w-3 h-3 animate-spin" />}
                    {j.status === "done" && <CheckCircle2 className="w-3 h-3 text-emerald-300" />}
                    <span className="max-w-[130px] truncate">{j.name}</span>
                    {j.status === "done" && j.count !== undefined && <span>({j.count})</span>}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Quick launcher bar: Clean Private Camera/Upload + Personal Scans Only (No test sample clutter!) */}
        {view === "workspace" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Mobile Camera + Upload Card with Shelf vs Multi-Angle Divider Mode Switcher */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0 && !scanning) {
                  handleUploadFiles(e.dataTransfer.files);
                }
              }}
              className="lg:col-span-7 bg-white rounded-[14px] border border-dashed border-[#111315]/25 hover:border-[#111315]/50 p-4 sm:p-5 space-y-3.5 transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex bg-[#F3F2EE] p-1 rounded-[10px] border border-[#111315]/10">
                  <button
                    type="button"
                    onClick={() => setUploadMode("shelf")}
                    className={`px-3 py-1 rounded-[7px] text-xs font-medium transition-colors ${
                      uploadMode === "shelf"
                        ? "bg-[#111315] text-white"
                        : "text-[#4B525A] hover:text-[#111315]"
                    }`}
                  >
                    {lang === "he"
                      ? "סריקת מדף (מוצרים רבים בצילום)"
                      : lang === "th"
                      ? "โหมดชั้นวาง (หลายชิ้นในรูปเดียว)"
                      : "Shelf Mode (many items / photo)"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMode("divider")}
                    className={`px-3 py-1 rounded-[7px] text-xs font-medium transition-colors ${
                      uploadMode === "divider"
                        ? "bg-[#111315] text-white"
                        : "text-[#4B525A] hover:text-[#111315]"
                    }`}
                  >
                    {lang === "he"
                      ? "רב-זוויות + תמונת מפריד (בגדים/פריטים)"
                      : lang === "th"
                      ? "โหมดหลายมุม + ภาพคั่น (เสื้อผ้า/ชิ้นเดี่ยว)"
                      : "Multi-Angle + Dividers (apparel/items)"}
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-[10px] bg-[#F3F2EE] text-[#111315] flex items-center justify-center shrink-0">
                    <Camera className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-[#111315]">
                      {uploadMode === "divider"
                        ? lang === "he"
                          ? "העלה אצווה עם תמונת שולחן ריקה בין פריט לפריט"
                          : lang === "th"
                          ? "อัปโหลดหลายรูปโดยถ่ายภาพพื้นว่างคั่นระหว่างแต่ละชิ้น"
                          : "Drop multi-angle batch with a blank divider photo between items"
                        : t.dropTitle}
                    </div>
                    <div className="text-xs text-[#4B525A] mt-0.5">
                      {uploadMode === "divider"
                        ? lang === "he"
                          ? "ה-AI מוחק את המפרידים, מקבץ את הזוויות לכל פריט ויוצר כרטיס מוצר אחד לכל פריט."
                          : lang === "th"
                          ? "AI จะลบภาพคั่นอัตโนมัติและรวมมุมถ่ายของแต่ละชิ้นเป็นการ์ดเดียว"
                          : "AI drops blank dividers, groups each item's angles, and reads tags + flaws automatically."
                        : t.dropSub}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() => cameraInputRef.current?.click()}
                    className="min-h-[46px] px-4 rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                  >
                    <Smartphone className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    {t.btnOpenCam}
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[46px] px-4 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-[#111315] text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                  >
                    <Upload className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    {t.btnPickFile}
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-[14px] border border-[#111315]/10 p-4 flex flex-col justify-between gap-2">
              <div className="text-xs font-semibold text-[#111315] flex items-center gap-1.5">
                <History className="w-4 h-4 text-[#78808A]" strokeWidth={1.75} />
                {t.myScans} ({scans.length})
              </div>
              {scans.length === 0 ? (
                <div className="text-xs text-[#78808A] py-2">{t.noScansYet}</div>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-24 overflow-y-auto">
                  {scans.slice(0, 8).map((sc) => (
                    <div
                      key={sc.id}
                      className={`px-2.5 py-1.5 rounded-[8px] text-xs flex items-center justify-between gap-1 transition-colors ${
                        activeScan?.id === sc.id
                          ? "bg-[#F3F2EE] text-[#111315] font-semibold"
                          : "hover:bg-[#FAF9F6] text-[#4B525A]"
                      }`}
                    >
                      <button
                        onClick={() => loadScan(sc.id)}
                        className="flex-1 text-start truncate"
                      >
                        {sc.filename}
                      </button>
                      <span className="text-[10px] font-mono-num bg-white px-1.5 py-0.5 rounded border border-[#111315]/10 shrink-0">
                        {sc.product_count}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntireScan(sc.id)}
                        className="p-1 rounded hover:bg-rose-50 text-[#78808A] hover:text-[#B91C1C] shrink-0"
                        title="Delete scan and all its images permanently"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* My Built-In Instant Store & Orders Dashboard (for sellers with NO Shopify/Woo store!) */}
        {view === "my_store" && <SellerStoreOrdersView />}

        {/* Active Scan Storefront */}
        {activeScan && view === "storefront" && (
          <StorefrontView
            scan={activeScan}
            focusedProduct={storefrontProduct}
            onSelectProduct={(p) => {
              setStorefrontProduct(p);
              window.history.pushState({}, "", p ? `/p/${p.id}` : `/store/${activeScan.id}`);
            }}
            onBackToStudio={() => {
              setView("workspace");
              setStorefrontProduct(null);
              window.history.pushState({}, "", "/");
            }}
          />
        )}

        {/* Active Scan Workspace */}
        {activeScan && view === "workspace" && (
          <>
            {/* Guided Workspace Action Hub (unslop-ui unified palette) */}
            <section className="bg-white rounded-[16px] border border-[#111315]/10 p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[#111315]/10">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" strokeWidth={1.75} />
                  <div>
                    <div className="text-sm sm:text-base font-semibold text-[#111315]">
                      {ux.nextStepHeader}
                    </div>
                    <div className="text-xs sm:text-sm text-[#4B525A] mt-0.5">
                      {ux.step1Ready(activeScan.products.length)}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveHandoff}
                    disabled={savingHandoff}
                    className="min-h-[40px] px-3.5 rounded-[10px] border border-[#111315]/15 bg-[#FAF9F6] hover:bg-[#F3F2EE] text-[#111315] text-xs font-medium flex items-center gap-1.5 transition-colors"
                  >
                    {savingHandoff ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Laptop className="w-3.5 h-3.5 text-[#4B525A]" strokeWidth={1.75} />
                    )}
                    {lang === "he"
                      ? "המשך מהמחשב"
                      : lang === "th"
                      ? "ทำต่อบนคอม"
                      : "Continue on desktop"}
                  </button>
                  <button
                    onClick={handleEnrichAll}
                    disabled={enrichingAll}
                    className="min-h-[40px] px-3.5 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-[#111315] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {enrichingAll ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Globe className="w-3.5 h-3.5 text-[#4B525A]" strokeWidth={1.75} />
                    )}
                    {t.btnEnrichAll}
                  </button>
                </div>
              </div>

              {/* Step 1: 1-Tap Profit Margin */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-[#111315]">
                      {ux.step2Label}
                    </span>
                    <span className="text-xs text-[#78808A]">
                      (
                      {adjustDraft === 0
                        ? t.pricingExact
                        : adjustDraft > 0
                        ? t.pricingHigher(adjustDraft)
                        : t.pricingLower(adjustDraft)}
                      )
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedPricing((v) => !v)}
                    className="text-xs font-medium text-[#C93D1D] hover:underline flex items-center gap-1 py-1"
                  >
                    {showAdvancedPricing ? ux.hidePricing : ux.morePricing}
                    {showAdvancedPricing ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-2">
                  {[0, 20, 35, 50].map((pct) => {
                    const active = adjustDraft === pct;
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          setAdjustDraft(pct);
                          applyBulkPricing(pct);
                        }}
                        className={`min-h-[42px] px-3 sm:px-4 rounded-[10px] text-sm font-mono-num font-medium border transition-colors ${
                          active
                            ? "bg-[#111315] border-[#111315] text-white"
                            : "bg-[#FAF9F6] border-[#111315]/15 text-[#111315] hover:border-[#111315]/40"
                        }`}
                      >
                        {pct > 0 ? `+${pct}%` : "0%"}
                      </button>
                    );
                  })}

                  {activeScan.products.some((p) => p.market_price && p.market_price > 0) && (
                    <button
                      type="button"
                      onClick={() => handlePriceByMarket(-5)}
                      disabled={applyingMarketPrice}
                      className="col-span-4 sm:col-span-1 min-h-[42px] px-4 rounded-[10px] bg-white hover:bg-[#FAF9F6] border border-[#111315]/15 text-[#111315] text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                    >
                      {applyingMarketPrice ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-[#15803D]" />
                      )}
                      {lang === "he"
                        ? "-5% מתחת למחיר השוק"
                        : lang === "th"
                        ? "ตั้งราคาต่ำกว่าตลาด -5%"
                        : "Beat online market (-5%)"}
                    </button>
                  )}
                </div>

                {/* Collapsible Advanced Pricing Controls */}
                {showAdvancedPricing && (
                  <div className="p-3.5 rounded-[12px] bg-[#FAF9F6] border border-[#111315]/10 space-y-3 mt-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PRICE_PRESETS.map((pct) => {
                        const active = adjustDraft === pct;
                        return (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => {
                              setAdjustDraft(pct);
                              applyBulkPricing(pct);
                            }}
                            className={`min-h-[36px] px-3 rounded-[8px] text-xs font-mono-num font-medium border transition-colors ${
                              active
                                ? "bg-[#111315] border-[#111315] text-white"
                                : "bg-white border-[#111315]/15 text-[#4B525A] hover:text-[#111315]"
                            }`}
                          >
                            {pct > 0 ? `+${pct}%` : `${pct}%`}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                        <span className="text-xs font-mono-num text-[#78808A]">-80%</span>
                        <input
                          type="range"
                          min={-80}
                          max={200}
                          step={5}
                          value={Math.max(-80, Math.min(200, adjustDraft))}
                          onChange={(e) => setAdjustDraft(Number(e.target.value))}
                          className="flex-1 accent-[#111315]"
                        />
                        <span className="text-xs font-mono-num text-[#15803D]">+200%</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-medium text-[#4B525A]">{t.changePct}</span>
                        <input
                          type="number"
                          min={-90}
                          max={500}
                          value={adjustDraft}
                          onChange={(e) => setAdjustDraft(Number(e.target.value))}
                          className="w-16 px-2 py-1.5 rounded-[8px] border border-[#111315]/15 text-xs font-mono-num font-medium text-center bg-white"
                          dir="ltr"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-medium text-[#4B525A]">
                          {t.rateLabel} ({activeScan.shelf_currency}→{activeScan.sell_currency}):
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          value={exchangeDraft}
                          onChange={(e) => setExchangeDraft(e.target.value)}
                          className="w-16 px-2 py-1.5 rounded-[8px] border border-[#111315]/15 text-xs font-mono-num text-center bg-white"
                          dir="ltr"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setExchangeDraft("1");
                            applyBulkPricing(adjustDraft, 1.0, roundingDraft, true);
                          }}
                          className="px-2.5 py-1.5 rounded-[8px] bg-white border border-[#111315]/15 hover:bg-[#F3F2EE] text-xs font-medium text-[#111315]"
                        >
                          {t.sameCurrencyBtn}
                        </button>
                      </div>

                      <select
                        value={roundingDraft}
                        onChange={(e) => setRoundingDraft(e.target.value as RoundingMode)}
                        className="px-2.5 py-1.5 rounded-[8px] border border-[#111315]/15 text-xs font-medium bg-white"
                      >
                        <option value="whole">{t.roundWhole}</option>
                        <option value="dot90">{t.round90}</option>
                        <option value="exact">{t.roundExact}</option>
                      </select>

                      <button
                        onClick={() => applyBulkPricing()}
                        disabled={applyingPricing}
                        className="min-h-[40px] px-4 rounded-[10px] bg-[#111315] hover:bg-[#26292E] text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                      >
                        {applyingPricing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {t.applyAllBtn(activeScan.products.length)}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Selling Paths */}
              <div className="space-y-2.5 pt-2 border-t border-[#111315]/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-[#111315]">
                    {ux.step3Label}
                  </span>
                  <span className="text-xs font-medium text-[#4B525A] flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-[#78808A]" />
                    {wallet?.plan_name === "unlimited" ? (
                      <span className="text-[#111315] font-semibold">
                        {ux.unlimitedFreeBadge}
                      </span>
                    ) : activeScan.export_unlocked ? (
                      <span className="text-[#15803D]">{t.unlockedMsg}</span>
                    ) : (
                      <span>{t.costLine(activePublishedCount)}</span>
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Path #1 (Recommended Primary): Major Marketplaces (Shipping, Payments & Returns Handled) */}
                  <button
                    type="button"
                    onClick={() => setShowSellPanel((v) => !v)}
                    className="min-h-[64px] p-3.5 sm:px-5 rounded-[12px] bg-[#C93D1D] hover:bg-[#AD3216] text-white text-start flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-[10px] bg-white/15 flex items-center justify-center shrink-0">
                        <Rocket className="w-5 h-5" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-semibold leading-tight">
                          {ux.sellExternalCta}
                        </div>
                        <div className="text-xs text-white/80 mt-0.5 leading-snug">
                          {ux.sellExternalSub}
                        </div>
                      </div>
                    </div>
                    {showSellPanel ? (
                      <ChevronUp className="w-5 h-5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-5 h-5 shrink-0" />
                    )}
                  </button>

                  {/* Path #2 (Secondary): Lightweight Shareable Catalog for Chat / DM / Local Pickup */}
                  <button
                    type="button"
                    onClick={() => {
                      setView("my_store");
                      setStorefrontProduct(null);
                    }}
                    className="min-h-[64px] p-3.5 sm:px-5 rounded-[12px] border bg-[#FAF9F6] border-[#111315]/15 hover:border-[#111315]/40 text-[#111315] text-start flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-[10px] bg-[#F3F2EE] text-[#111315] flex items-center justify-center shrink-0">
                        <Store className="w-5 h-5" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-semibold leading-tight">
                          {ux.sellInstantCta}
                        </div>
                        <div className="text-xs text-[#4B525A] mt-0.5 leading-snug">
                          {ux.sellInstantSub}
                        </div>
                      </div>
                    </div>
                  </button>
                </div>

                {/* Expandable Spacious External Upload & CSV Export Panel */}
                {showSellPanel && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5 mt-2">
                    <div className="space-y-2">
                      <div className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                        <Rocket className="w-4 h-4 text-indigo-600" />
                        {t.autoPublishLabel}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                        <button
                          onClick={() => handlePublishPlatform("shopify")}
                          disabled={publishingPlatform !== null}
                          className={`min-h-[44px] px-3 rounded-[10px] text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                            integrations?.shopify_ready
                              ? "bg-[#15803D] border-[#15803D] text-white hover:opacity-95"
                              : "bg-white border-[#111315]/15 text-[#111315] hover:bg-[#FAF9F6]"
                          }`}
                        >
                          {publishingPlatform === "shopify" ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <ShoppingBag className="w-4 h-4" />
                          )}
                          {integrations?.shopify_ready ? ux.publishShopifyBtn : ux.connectShopifyBtn}
                        </button>

                        <button
                          onClick={() => handlePublishPlatform("shopee")}
                          disabled={publishingPlatform !== null}
                          className={`min-h-[44px] px-3 rounded-[10px] text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                            integrations?.shopee_ready
                              ? "bg-[#C93D1D] border-[#C93D1D] text-white hover:bg-[#AD3216]"
                              : "bg-white border-[#111315]/15 text-[#111315] hover:bg-[#FAF9F6]"
                          }`}
                        >
                          {publishingPlatform === "shopee" ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Store className="w-4 h-4" />
                          )}
                          {integrations?.shopee_ready
                            ? lang === "he"
                              ? "העלה ל-Shopee API"
                              : lang === "th"
                              ? "ส่งขึ้น Shopee API"
                              : "Publish to Shopee"
                            : lang === "he"
                            ? "חבר Shopee API"
                            : lang === "th"
                            ? "เชื่อมต่อ Shopee API"
                            : "Connect Shopee API"}
                        </button>

                        <button
                          onClick={() => handlePublishPlatform("tiktok")}
                          disabled={publishingPlatform !== null}
                          className={`min-h-[44px] px-3 rounded-[10px] text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                            integrations?.tiktok_ready
                              ? "bg-[#111315] border-[#111315] text-white hover:bg-[#26292E]"
                              : "bg-white border-[#111315]/15 text-[#111315] hover:bg-[#FAF9F6]"
                          }`}
                        >
                          {publishingPlatform === "tiktok" ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Rocket className="w-4 h-4" />
                          )}
                          {integrations?.tiktok_ready
                            ? lang === "he"
                              ? "העלה ל-TikTok Shop"
                              : lang === "th"
                              ? "ส่งขึ้น TikTok Shop"
                              : "Publish to TikTok"
                            : lang === "he"
                            ? "חבר TikTok Shop API"
                            : lang === "th"
                            ? "เชื่อมต่อ TikTok API"
                            : "Connect TikTok API"}
                        </button>

                        <button
                          onClick={() => handlePublishPlatform("woocommerce")}
                          disabled={publishingPlatform !== null}
                          className={`min-h-[44px] px-3 rounded-[10px] text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                            integrations?.woo_ready
                              ? "bg-[#111315] border-[#111315] text-white hover:bg-[#26292E]"
                              : "bg-white border-[#111315]/15 text-[#111315] hover:bg-[#FAF9F6]"
                          }`}
                        >
                          {publishingPlatform === "woocommerce" ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Rocket className="w-4 h-4" />
                          )}
                          {integrations?.woo_ready ? ux.publishWooBtn : ux.connectWooBtn}
                        </button>

                        <button
                          onClick={() => handlePublishPlatform("webhook")}
                          disabled={publishingPlatform !== null}
                          className={`min-h-[44px] px-3 rounded-[10px] text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                            integrations?.webhook_ready
                              ? "bg-[#111315] border-[#111315] text-white hover:bg-[#26292E]"
                              : "bg-white border-[#111315]/15 text-[#111315] hover:bg-[#FAF9F6]"
                          }`}
                        >
                          {publishingPlatform === "webhook" ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Plug className="w-4 h-4" />
                          )}
                          {integrations?.webhook_ready
                            ? ux.sendWebhookBtn(integrations.webhook_platform_label)
                            : ux.connectWebhookBtn}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3 pt-3 border-t border-[#111315]/10">
                      {/* Region Tabs + Live-Show #1/#2 Numbering Toggle */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex bg-white p-1 rounded-[10px] border border-[#111315]/10">
                          <button
                            type="button"
                            onClick={() => setExportRegion("us")}
                            className={`px-3 py-1 rounded-[7px] text-xs font-medium transition-colors ${
                              exportRegion === "us"
                                ? "bg-[#111315] text-white"
                                : "text-[#4B525A] hover:text-[#111315]"
                            }`}
                          >
                            {lang === "he"
                              ? "ארה״ב וגלובלי (Shopify / Whatnot / eBay / Amazon)"
                              : lang === "th"
                              ? "สหรัฐฯ & สากล (Shopify / Whatnot / eBay / Amazon)"
                              : "US & Global (Shopify / Whatnot / eBay / Amazon)"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setExportRegion("th")}
                            className={`px-3 py-1 rounded-[7px] text-xs font-medium transition-colors ${
                              exportRegion === "th"
                                ? "bg-[#111315] text-white"
                                : "text-[#4B525A] hover:text-[#111315]"
                            }`}
                          >
                            {lang === "he"
                              ? "תאילנד ו-SEA (Shopee / Lazada)"
                              : lang === "th"
                              ? "ประเทศไทย (Shopee / Lazada)"
                              : "Thailand & SEA (Shopee / Lazada)"}
                          </button>
                        </div>

                        <label className="flex items-center gap-2 text-xs font-medium text-[#111315] cursor-pointer bg-white px-3 py-1.5 rounded-[10px] border border-[#111315]/15">
                          <input
                            type="checkbox"
                            checked={numberTitlesExport}
                            onChange={(e) => setNumberTitlesExport(e.target.checked)}
                            className="accent-[#C93D1D]"
                          />
                          <span>
                            {lang === "he"
                              ? "מספר כותרות לשידור חי (#1, #2, #3...)"
                              : lang === "th"
                              ? "ใส่เลขหน้าชื่อสินค้าสำหรับไลฟ์สด (#1, #2, #3...)"
                              : "Number titles for live shows (#1, #2, #3...)"}
                          </span>
                        </label>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                        {exportRegion === "us" ? (
                          <>
                            <button
                              onClick={() => handleExportDownload("shopify")}
                              disabled={exportingFmt !== null}
                              className="min-h-[44px] px-3 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-[#111315] text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                            >
                              {exportingFmt === "shopify" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Download className="w-4 h-4 text-[#15803D]" />
                              )}
                              Shopify CSV
                            </button>

                            <button
                              onClick={() => handleExportDownload("whatnot")}
                              disabled={exportingFmt !== null}
                              className="min-h-[44px] px-3 rounded-[10px] border border-[#111315] bg-[#111315] hover:bg-[#26292E] text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                            >
                              {exportingFmt === "whatnot" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Download className="w-4 h-4" />
                              )}
                              Whatnot CSV
                            </button>

                            <button
                              onClick={() => handleExportDownload("ebay")}
                              disabled={exportingFmt !== null}
                              className="min-h-[44px] px-3 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-[#111315] text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                            >
                              {exportingFmt === "ebay" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Download className="w-4 h-4 text-[#4B525A]" />
                              )}
                              eBay US CSV
                            </button>

                            <button
                              onClick={() => handleExportDownload("amazon")}
                              disabled={exportingFmt !== null}
                              className="min-h-[44px] px-3 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-[#111315] text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                            >
                              {exportingFmt === "amazon" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Download className="w-4 h-4 text-[#4B525A]" />
                              )}
                              Amazon CSV
                            </button>

                            <button
                              onClick={() => handleExportDownload("woocommerce")}
                              disabled={exportingFmt !== null}
                              className="min-h-[44px] px-3 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-[#111315] text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                            >
                              {exportingFmt === "woocommerce" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Download className="w-4 h-4 text-[#4B525A]" />
                              )}
                              Woo CSV
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => handleExportDownload("shopee")}
                              disabled={exportingFmt !== null}
                              className="min-h-[44px] px-3 rounded-[10px] border border-[#C93D1D] bg-[#C93D1D] hover:bg-[#AD3216] text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                            >
                              {exportingFmt === "shopee" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Download className="w-4 h-4" />
                              )}
                              Shopee / Lazada CSV
                            </button>

                            <button
                              onClick={() => handleExportDownload("shopify")}
                              disabled={exportingFmt !== null}
                              className="min-h-[44px] px-3 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-[#111315] text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                            >
                              {exportingFmt === "shopify" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Download className="w-4 h-4 text-[#15803D]" />
                              )}
                              Shopify CSV
                            </button>

                            <button
                              onClick={() => handleExportDownload("woocommerce")}
                              disabled={exportingFmt !== null}
                              className="min-h-[44px] px-3 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-[#111315] text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                            >
                              {exportingFmt === "woocommerce" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Download className="w-4 h-4 text-[#4B525A]" />
                              )}
                              Woo CSV
                            </button>
                          </>
                        )}

                        <button
                          onClick={() => handleExportDownload("excel")}
                          disabled={exportingFmt !== null}
                          className="min-h-[44px] px-3 rounded-[10px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-[#111315] text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                        >
                          {exportingFmt === "excel" ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <FileSpreadsheet className="w-4 h-4 text-[#15803D]" />
                          )}
                          Excel CSV
                        </button>

                        <button
                          onClick={() => setShowLaunchGuide(true)}
                          className="min-h-[44px] px-3 rounded-[10px] border border-[#111315]/15 bg-[#FAF9F6] hover:bg-[#F3F2EE] text-[#111315] text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <HelpCircle className="w-4 h-4 text-[#4B525A]" />
                          {ux.launchGuideBtn}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Power-Seller SKU Builder, Cost/Bin Tracking & Saved Presets */}
            <PowerSellerPanel
              scan={activeScan}
              isMasterCatalog={isMasterCatalog}
              settings={settings}
              onScanUpdated={(updated) => setActiveScan(updated)}
              onSettingsUpdated={setSettings}
              onToast={(kind, text) => setStatusBanner({ kind, text })}
            />

            {/* Split Workspace: Interactive Shelf Map (or Master Catalog full-width grid) */}
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {!isMasterCatalog && (
                <div className="xl:col-span-5 xl:sticky xl:top-20">
                  <ShelfOverlay
                    scan={activeScan}
                    products={filteredProducts}
                    hoveredProductId={hoveredProductId}
                    selectedProductId={editingProduct?.id || null}
                    onHoverProduct={setHoveredProductId}
                    onSelectProduct={(p) => setEditingProduct(p)}
                    onDeleteSourcePhoto={handleDeleteSourcePhoto}
                  />
                </div>
              )}

              <div className={isMasterCatalog ? "xl:col-span-12 space-y-4" : "xl:col-span-7 space-y-4"}>
                <div className="bg-white rounded-[14px] border border-[#111315]/10 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="w-4 h-4 text-[#78808A] absolute start-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder={t.searchPlaceholder}
                        className="w-full ps-9 pe-3 py-2 rounded-[10px] border border-[#111315]/15 text-xs focus:outline-none focus:border-[#111315]"
                      />
                    </div>

                    <select
                      value={rowFilter}
                      onChange={(e) =>
                        setRowFilter(e.target.value === "all" ? "all" : Number(e.target.value))
                      }
                      className="px-3 py-2 rounded-[10px] border border-[#111315]/15 text-xs font-medium text-[#111315] bg-white"
                    >
                      <option value="all">{t.allRows} ({activeScan.products.length})</option>
                      {rowsAvailable.map((r) => (
                        <option key={r} value={r}>
                          {t.rowLabel} {r}
                        </option>
                      ))}
                    </select>

                    <select
                      value={catFilter}
                      onChange={(e) => setCatFilter(e.target.value)}
                      className="px-3 py-2 rounded-[10px] border border-[#111315]/15 text-xs font-medium text-[#111315] bg-white"
                    >
                      {categoriesAvailable.map((c) => (
                        <option key={c} value={c}>
                          {c === "__ALL__" ? t.allCats : c}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedIds(
                          selectedIds.length === filteredProducts.length
                            ? []
                            : filteredProducts.map((p) => p.id)
                        )
                      }
                      className="px-3 py-2 rounded-[10px] border border-[#111315]/15 bg-[#FAF9F6] hover:bg-[#F3F2EE] text-xs font-medium text-[#111315]"
                    >
                      {selectedIds.length === filteredProducts.length && filteredProducts.length > 0
                        ? lang === "he"
                          ? "בטל בחירה"
                          : lang === "th"
                          ? "ยกเลิกเลือก"
                          : "Clear selection"
                        : lang === "he"
                        ? `בחר הכל (${filteredProducts.length})`
                        : lang === "th"
                        ? `เลือกทั้งหมด (${filteredProducts.length})`
                        : `Select all (${filteredProducts.length})`}
                    </button>
                  </div>

                  {/* Multi-Select Batch Action Bar (Title Suffix, Publish/Hide, Bulk Delete) */}
                  {selectedIds.length > 0 && (
                    <div className="pt-2.5 border-t border-[#111315]/10 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono-num font-semibold text-[#111315] px-2 py-1 rounded-[8px] bg-[#F3F2EE]">
                        {selectedIds.length}{" "}
                        {lang === "he" ? "נבחרו" : lang === "th" ? "รายการที่เลือก" : "selected"}
                      </span>

                      <input
                        type="text"
                        value={bulkSuffix}
                        onChange={(e) => setBulkSuffix(e.target.value)}
                        placeholder={
                          lang === "he"
                            ? "סיומת לכותרת (למשל - Brand New)"
                            : lang === "th"
                            ? "เพิ่มข้อความท้ายชื่อ (เช่น - ของแท้)"
                            : "Title suffix (e.g. - Brand New)"
                        }
                        className="flex-1 min-w-[160px] px-3 py-1.5 rounded-[8px] border border-[#111315]/15 text-xs bg-[#FAF9F6]"
                      />

                      <button
                        type="button"
                        disabled={batchBusy || !bulkSuffix.trim()}
                        onClick={() => handleBatchEdit({ title_suffix: bulkSuffix })}
                        className="px-3 py-1.5 rounded-[8px] bg-[#111315] hover:bg-[#26292E] text-white text-xs font-medium disabled:opacity-40"
                      >
                        {lang === "he" ? "הוסף לכותרות" : lang === "th" ? "เพิ่มท้ายชื่อ" : "Add suffix"}
                      </button>

                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={() => handleBatchEdit({ published: true })}
                        className="px-2.5 py-1.5 rounded-[8px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-xs font-medium text-[#15803D]"
                      >
                        {lang === "he" ? "הצג" : lang === "th" ? "เปิดขาย" : "Publish"}
                      </button>

                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={() => handleBatchEdit({ published: false })}
                        className="px-2.5 py-1.5 rounded-[8px] border border-[#111315]/15 bg-white hover:bg-[#FAF9F6] text-xs font-medium text-[#4B525A]"
                      >
                        {lang === "he" ? "הסתר" : lang === "th" ? "ซ่อน" : "Hide"}
                      </button>

                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={() => handleBatchEdit({ delete: true })}
                        className="px-2.5 py-1.5 rounded-[8px] border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-medium text-rose-700"
                      >
                        {lang === "he" ? "מחק נבחרים" : lang === "th" ? "ลบที่เลือก" : "Delete"}
                      </button>
                    </div>
                  )}
                </div>

                {filteredProducts.length === 0 ? (
                  <div className="bg-white rounded-[14px] border border-[#111315]/10 p-10 text-center text-sm text-[#78808A]">
                    {ux.noFilterMatch}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredProducts.map((product, idx) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        index={idx}
                        isHighlighted={hoveredProductId === product.id}
                        isSelected={selectedIds.includes(product.id)}
                        isEnriching={Boolean(enrichingIds[product.id])}
                        isGeneratingStudio={Boolean(studioGenIds[product.id])}
                        onHover={setHoveredProductId}
                        onToggleSelect={handleToggleSelect}
                        onZoomImage={(url, title) => setZoomedImage({ url, title })}
                        onDragStartCard={setDraggedId}
                        onDropCard={handleDropCard}
                        onMoveOrder={handleMoveCardStep}
                        canMoveUp={idx > 0}
                        canMoveDown={idx < filteredProducts.length - 1}
                        onEdit={setEditingProduct}
                        onEnrich={handleEnrichSingle}
                        onGenerateStudio={handleGenerateStudioPackshot}
                        onSwitchImageMode={handleSwitchImageMode}
                        onSelectWebImage={handleSelectWebImage}
                        onTogglePublish={handleTogglePublish}
                        onDelete={handleDeleteProduct}
                        onOpenSharePage={openSharePage}
                      />
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {/* Empty welcome state — unslop-ui unified studio palette */}
        {!activeScan && !scanning && view === "workspace" && (
          <section className="bg-white rounded-[16px] border border-[#111315]/10 p-6 sm:p-9 max-w-4xl mx-auto space-y-6">
            <div className="text-center space-y-2 max-w-2xl mx-auto">
              <h2 className="text-2xl font-semibold text-[#111315]">
                {t.welcomeTitle(user.display_name, wallet?.credits_balance ?? 15)}
              </h2>
              <p className="text-sm text-[#4B525A] leading-relaxed">{t.welcomeDesc}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {ux.onboardSteps.map((st) => (
                <div
                  key={st.num}
                  className="p-4 rounded-[12px] bg-[#FAF9F6] border border-[#111315]/10 space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#111315] text-white text-xs font-mono-num font-semibold flex items-center justify-center shrink-0">
                      {st.num}
                    </span>
                    <span className="font-semibold text-xs text-[#111315]">{st.title}</span>
                  </div>
                  <p className="text-xs text-[#4B525A] leading-relaxed">{st.desc}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                onClick={() => cameraInputRef.current?.click()}
                className="min-h-[48px] px-5 rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Smartphone className="w-4 h-4" strokeWidth={1.75} />
                {t.btnOpenCam}
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[48px] px-5 rounded-[10px] bg-[#111315] hover:bg-[#26292E] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Upload className="w-4 h-4" strokeWidth={1.75} />
                {t.btnPickFile}
              </button>
              <button
                onClick={() => setView("my_store")}
                className="min-h-[46px] px-4 rounded-[10px] bg-[#F3F2EE] border border-[#111315]/10 text-[#111315] font-medium text-sm hover:bg-[#E8E6E0] flex items-center justify-center gap-2 transition-colors"
              >
                <Store className="w-4 h-4" strokeWidth={1.75} />
                {ux.btnOpenInstant}
              </button>
              <button
                onClick={() => setShowLaunchGuide(true)}
                className="min-h-[46px] px-4 rounded-[10px] border border-[#111315]/15 bg-white text-[#4B525A] font-medium text-sm hover:bg-[#FAF9F6] flex items-center justify-center gap-2 transition-colors"
              >
                <HelpCircle className="w-4 h-4 text-[#4B525A]" strokeWidth={1.75} />
                {ux.btnOpenGuide}
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Native-Style 4-Tab Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FAF9F6]/95 backdrop-blur-md border-t border-[#111315]/10 px-2 py-1.5 grid grid-cols-4 gap-1">
        <button
          type="button"
          onClick={() => cameraInputRef.current?.click()}
          disabled={scanning}
          className="min-h-[54px] rounded-[10px] bg-[#C93D1D] text-white font-medium text-[11px] flex flex-col items-center justify-center gap-1 disabled:opacity-60 transition-colors"
        >
          <Camera className="w-5 h-5" strokeWidth={1.75} />
          <span className="leading-none truncate max-w-full px-1">{ux.tabScan}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (scans.length > 1 && view === "workspace" && !isMasterCatalog) {
              openMasterCatalog();
            } else {
              setView("workspace");
              setIsMasterCatalog(false);
              setStorefrontProduct(null);
            }
          }}
          className={`min-h-[54px] rounded-[10px] text-[11px] font-medium flex flex-col items-center justify-center gap-1 transition-colors ${
            view === "workspace"
              ? "bg-[#F3F2EE] text-[#111315]"
              : "text-[#4B525A] hover:bg-[#F3F2EE]/60"
          }`}
        >
          <Layers className="w-5 h-5" strokeWidth={1.75} />
          <span className="leading-none truncate max-w-full px-1">{ux.tabCatalog}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setView("my_store");
            setStorefrontProduct(null);
          }}
          className={`relative min-h-[54px] rounded-[10px] text-[11px] font-medium flex flex-col items-center justify-center gap-1 transition-colors ${
            view === "my_store"
              ? "bg-[#F3F2EE] text-[#111315]"
              : "text-[#4B525A] hover:bg-[#F3F2EE]/60"
          }`}
        >
          <Store className="w-5 h-5" strokeWidth={1.75} />
          <span className="leading-none truncate max-w-full px-1">{ux.tabShop}</span>
          {newOrdersCount > 0 && (
            <span className="absolute top-1 end-2 px-1.5 py-0.5 rounded-full bg-[#15803D] text-white text-[9px] font-mono-num">
              {newOrdersCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setShowLaunchGuide(true)}
          className="min-h-[54px] rounded-[10px] text-[11px] font-medium text-[#4B525A] hover:bg-[#F3F2EE]/60 flex flex-col items-center justify-center gap-1 transition-colors"
        >
          <HelpCircle className="w-5 h-5 text-[#111315]" strokeWidth={1.75} />
          <span className="leading-none truncate max-w-full px-1">{ux.tabSell}</span>
        </button>
      </nav>

      {/* Modals */}
      {editingProduct && (
        <ProductModal
          product={editingProduct}
          onClose={() => setEditingProduct(null)}
          onUpdated={replaceProductInState}
          onScanSplit={(updatedScan) => {
            setActiveScan(updatedScan);
            refreshScanList().catch(() => {});
          }}
          onOpenSharePage={openSharePage}
        />
      )}

      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 bg-[#111315]/90 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setZoomedImage(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImage(null)}
            aria-label="Close zoom"
            className="absolute top-4 end-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomedImage.url}
            alt={zoomedImage.title}
            className="max-w-[92vw] max-h-[88vh] object-contain rounded-[12px] bg-white p-2"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {showSettings && settings && (
        <SettingsModal
          settings={settings}
          onClose={() => setShowSettings(false)}
          onSaved={setSettings}
        />
      )}

      {showIntegrations && integrations && (
        <IntegrationsModal
          integrations={integrations}
          onClose={() => setShowIntegrations(false)}
          onUpdated={(updated) => {
            setIntegrations(updated);
            api.getSettings().then(setSettings).catch(() => {});
          }}
        />
      )}

      {showLaunchGuide && (
        <StoreLaunchGuideModal
          onClose={() => setShowLaunchGuide(false)}
          onOpenMyStore={() => setView("my_store")}
          onOpenApis={() => setShowIntegrations(true)}
        />
      )}

      {csvHelperFormat && (
        <CsvImportHelperModal
          format={csvHelperFormat}
          onClose={() => setCsvHelperFormat(null)}
        />
      )}

      {showBilling && wallet && (
        <BillingModal
          wallet={wallet}
          shortfallNotice={billingShortfall}
          onClose={() => {
            setShowBilling(false);
            setBillingShortfall(null);
          }}
          onWalletUpdated={setWallet}
        />
      )}
    </div>
  );
}
