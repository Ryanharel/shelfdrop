import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Globe,
  HelpCircle,
  Loader2,
  Plug,
  Save,
  ShoppingBag,
  Sparkles,
  Webhook,
  X,
  XCircle,
} from "lucide-react";
import { api } from "../api";
import { useI18n, type Lang } from "../i18n";
import type { IntegrationsView } from "../types";

interface Props {
  integrations: IntegrationsView;
  onClose: () => void;
  onUpdated: (updated: IntegrationsView) => void;
}

type TabId = "stores" | "catalog" | "vision";

const COPY: Record<
  Lang,
  {
    headerTitle: string;
    headerSub: string;
    tabStores: string;
    tabCatalog: string;
    tabVision: string;
    savedMsg: string;
    connected: string;
    testBtn: string;
    howToGet: string;
    noApiHint: string;
    shopifyTitle: string;
    shopifyOauthBtn: string;
    shopifyDomainLabel: string;
    shopifyApiVer: string;
    shopifyTokenLabel: string;
    shopifyAuto: string;
    shopifySteps: string[];
    wooDomainLabel: string;
    wooAuto: string;
    wooSteps: string[];
    webhookTitle: string;
    webhookNameLabel: string;
    webhookKeyLabel: string;
    webhookUrlLabel: string;
    webhookAuto: string;
    webhookSteps: string[];
    includedBannerTitle: string;
    includedCatalogDesc: string;
    includedVisionDesc: string;
    autoSelectWeb: string;
    footerNote: string;
    close: string;
    save: string;
    enterShopifyDomainErr: string;
  }
> = {
  en: {
    headerTitle: "Connect Your Stores & Auto-Publish (Private to Your Account)",
    headerSub: "Connect Shopify, WooCommerce, or TikTok Webhook once — then upload entire shelves in 1 click.",
    tabStores: "1. Online Stores (Shopify / Woo / TikTok)",
    tabCatalog: "2. Web Packshot Search (Included)",
    tabVision: "3. Vision AI Engine (Included)",
    savedMsg: "Connections saved securely to your private account!",
    connected: "Connected",
    testBtn: "Test Connection",
    howToGet: "How do I get these keys? (1-minute guide)",
    noApiHint: "Don't want to set up API keys? You can always use our 1-Click CSV Exports or Built-In Instant Shop with zero setup!",
    shopifyTitle: "Shopify Store Auto-Upload",
    shopifyOauthBtn: "Connect Shopify (1-Click OAuth)",
    shopifyDomainLabel: "Shopify Store Domain",
    shopifyApiVer: "API Version",
    shopifyTokenLabel: "Admin API Access Token",
    shopifyAuto: "Auto-publish to Shopify immediately after every shelf scan",
    shopifySteps: [
      "Open your Shopify Admin → Settings → Apps and sales channels → Develop apps.",
      "Click 'Create an app' (e.g. ShelfDrop AI) → Configure Admin API scopes → check 'write_products' & 'read_products' → Save.",
      "Click 'Install app' → Reveal & copy the Admin API access token (starts with shpat_...) and paste it below.",
    ],
    wooDomainLabel: "WordPress / WooCommerce Store URL",
    wooAuto: "Auto-publish to WooCommerce immediately after every shelf scan",
    wooSteps: [
      "Open WordPress Admin → WooCommerce → Settings → Advanced → REST API.",
      "Click 'Add key', set Description = 'ShelfDrop AI', Permissions = 'Read/Write', then click 'Generate API key'.",
      "Copy the Consumer Key (ck_...) and Consumer Secret (cs_...) below and click Test Connection.",
    ],
    webhookTitle: "TikTok Shop / Make.com / Zapier / Custom Webhook",
    webhookNameLabel: "Connection Label",
    webhookKeyLabel: "API Key / Bearer Token (Optional)",
    webhookUrlLabel: "Webhook / Endpoint URL",
    webhookAuto: "Automatically send scanned products to this Webhook after every scan",
    webhookSteps: [
      "Create a free scenario in Make.com, Zapier, or n8n with a 'Custom Webhook' trigger.",
      "Paste the generated Webhook URL below and connect the next step to TikTok Shop, Google Sheets, or Airtable.",
      "Every time you click 'Send to Webhook', ShelfDrop sends clean JSON with titles, prices, descriptions & public CDN image URLs.",
    ],
    includedBannerTitle: "Already Included & Active by ShelfDrop AI — No API Key Required!",
    includedCatalogDesc:
      "ShelfDrop AI automatically runs our built-in 4-layer web packshot engine (Google Shopping SerpAPI → Open Beauty Facts → DuckDuckGo) for every scan. Only enter keys below if you prefer using your own quotas.",
    includedVisionDesc:
      "Gemini Vision AI is already built-in and active on ShelfDrop AI. Leave this empty unless you want to supply your own Gemini or OpenAI API key.",
    autoSelectWeb: "Automatically use official web catalog packshots when a high-confidence match is found",
    footerNote: "Empty password fields keep your existing saved credentials.",
    close: "Close",
    save: "Save Connections",
    enterShopifyDomainErr: "Enter your Shopify store domain first (e.g. mystore.myshopify.com).",
  },
  th: {
    headerTitle: "เชื่อมต่อร้านค้าและอัปโหลดสินค้าอัตโนมัติ (เฉพาะบัญชีของคุณ)",
    headerSub: "ตั้งค่า Shopify, WooCommerce หรือ TikTok Webhook เพียงครั้งเดียว แล้วอัปโหลดสินค้าทั้งชั้นวางได้ในคลิกเดียว",
    tabStores: "1. เชื่อมต่อร้านค้า (Shopify / Woo / TikTok)",
    tabCatalog: "2. ค้นหาภาพสินค้าจากเว็บ (เปิดใช้งานแล้ว)",
    tabVision: "3. ระบบ Vision AI (เปิดใช้งานแล้ว)",
    savedMsg: "บันทึกการเชื่อมต่อเรียบร้อยแล้ว!",
    connected: "เชื่อมต่อแล้ว",
    testBtn: "ทดสอบการเชื่อมต่อ",
    howToGet: "วิธีรับรหัส API ง่ายๆ ใน 1 นาที",
    noApiHint: "ไม่อยากตั้งค่า API? คุณสามารถดาวน์โหลดไฟล์ CSV (Shopee, Lazada, Shopify, eBay) หรือเปิดหน้าร้านสำเร็จรูปได้ทันทีโดยไม่ต้องใช้ API!",
    shopifyTitle: "อัปโหลดอัตโนมัติขึ้น Shopify",
    shopifyOauthBtn: "เชื่อมต่อ Shopify ในคลิกเดียว",
    shopifyDomainLabel: "โดเมนร้าน Shopify",
    shopifyApiVer: "เวอร์ชัน API",
    shopifyTokenLabel: "Admin API Access Token",
    shopifyAuto: "อัปโหลดขึ้น Shopify อัตโนมัติทันทีหลังสแกนเสร็จ",
    shopifySteps: [
      "เข้าสู่ Shopify Admin → Settings → Apps and sales channels → Develop apps",
      "กด 'Create an app' ตั้งชื่อ ShelfDrop AI → Configure Admin API scopes → ติ๊กเลือก 'write_products' และ 'read_products' → Save",
      "กด 'Install app' แล้วคัดลอก Admin API access token (ขึ้นต้นด้วย shpat_...) มาวางด้านล่าง",
    ],
    wooDomainLabel: "ลิงก์ร้าน WordPress / WooCommerce",
    wooAuto: "อัปโหลดขึ้น WooCommerce อัตโนมัติทันทีหลังสแกนเสร็จ",
    wooSteps: [
      "เข้า WordPress Admin → WooCommerce → Settings → Advanced → REST API",
      "กด 'Add key' ตั้งสิทธิ์เป็น 'Read/Write' แล้วกด 'Generate API key'",
      "คัดลอก Consumer Key (ck_...) และ Consumer Secret (cs_...) มาวางด้านล่างแล้วกดทดสอบ",
    ],
    webhookTitle: "TikTok Shop / Make.com / Zapier / Webhook",
    webhookNameLabel: "ชื่อการเชื่อมต่อ",
    webhookKeyLabel: "API Key / Bearer Token (ไม่บังคับ)",
    webhookUrlLabel: "ลิงก์ Webhook URL",
    webhookAuto: "ส่งข้อมูลสินค้าไปยัง Webhook อัตโนมัติหลังสแกนทุกครั้ง",
    webhookSteps: [
      "สร้าง Scenario ใน Make.com, Zapier หรือ n8n โดยใช้ตัวเริ่มต้นแบบ Custom Webhook",
      "นำ Webhook URL มาวางด้านล่าง แล้วเชื่อมต่อไปยัง TikTok Shop หรือ Google Sheets",
      "ระบบจะส่งชื่อสินค้า ราคา คำอธิบาย และลิงก์ภาพสินค้าความละเอียดสูงให้อัตโนมัติ",
    ],
    includedBannerTitle: "ระบบเปิดใช้งานให้ฟรีใน ShelfDrop AI แล้ว — ไม่จำเป็นต้องกรอกคีย์เอง!",
    includedCatalogDesc:
      "ShelfDrop AI ดึงภาพสินค้าจากเว็บ (Google Shopping, Open Beauty Facts, DuckDuckGo) ให้อัตโนมัติอยู่แล้ว ช่องด้านล่างสำหรับผู้ที่ต้องการใช้คีย์ส่วนตัวเท่านั้น",
    includedVisionDesc:
      "ระบบ Gemini Vision AI เปิดใช้งานพร้อมสแกนอยู่แล้ว ไม่ต้องกรอกคีย์เพิ่ม เว้นแต่ต้องการใช้คีย์ส่วนตัว",
    autoSelectWeb: "ใช้ภาพแคตตาล็อกทางการจากเว็บโดยอัตโนมัติเมื่อพบสินค้าที่ตรงกัน",
    footerNote: "หากเว้นช่องรหัสผ่านว่างไว้ ระบบจะคงค่าเดิมที่บันทึกไว้",
    close: "ปิด",
    save: "บันทึกการเชื่อมต่อ",
    enterShopifyDomainErr: "กรุณากรอกโดเมนร้าน Shopify ก่อน (เช่น mystore.myshopify.com)",
  },
  he: {
    headerTitle: "חיבור חנויות והעלאה אוטומטית (פרטי לחשבון שלך)",
    headerSub: "חבר פעם אחת את Shopify, WooCommerce או TikTok Webhook — והעלה מדפים שלמים בלחיצת כפתור.",
    tabStores: "1. חיבור לחנויות (Shopify / Woo / TikTok)",
    tabCatalog: "2. חיפוש תמונות קטלוג (כלול ופעיל)",
    tabVision: "3. מנוע Vision AI (כלול ופעיל)",
    savedMsg: "החיבורים נשמרו בהצלחה לחשבון האישי שלך!",
    connected: "מחובר",
    testBtn: "בדוק חיבור",
    howToGet: "איך מוציאים את המפתחות? (מדריך של דקה)",
    noApiHint: "לא רוצה להתעסק עם מפתחות API? תמיד אפשר להשתמש בייצוא CSV בלחיצה (Shopify / eBay / Amazon / Shopee) או בחנות המובנית שלנו ללא שום הגדרה!",
    shopifyTitle: "חיבור ישיר לחנות Shopify",
    shopifyOauthBtn: "חבר Shopify בלחיצה (OAuth)",
    shopifyDomainLabel: "דומיין החנות ב-Shopify",
    shopifyApiVer: "גרסת API",
    shopifyTokenLabel: "Admin API Access Token",
    shopifyAuto: "העלאה אוטומטית ל-Shopify מיד בסיום כל סריקת מדף",
    shopifySteps: [
      "היכנס ללוח הבקרה של Shopify ← Settings ← Apps and sales channels ← Develop apps.",
      "לחץ 'Create an app' (למשל ShelfDrop AI) ← Configure Admin API scopes ← סמן 'write_products' ו-'read_products' ← שמור.",
      "לחץ 'Install app' ← העתק את ה-Admin API access token (מתחיל ב-shpat_...) והדבק כאן למטה.",
    ],
    wooDomainLabel: "כתובת חנות WordPress / WooCommerce",
    wooAuto: "העלאה אוטומטית ל-WooCommerce מיד בסיום כל סריקת מדף",
    wooSteps: [
      "היכנס ל-WordPress Admin ← WooCommerce ← Settings ← Advanced ← REST API.",
      "לחץ 'Add key', הגדר הרשאות 'Read/Write' ולחץ 'Generate API key'.",
      "העתק לכאן את Consumer Key (מתחיל ב-ck_) ו-Consumer Secret (מתחיל ב-cs_) ולחץ 'בדוק חיבור'.",
    ],
    webhookTitle: "TikTok Shop / Make.com / Zapier / Webhook מותאם",
    webhookNameLabel: "שם החיבור",
    webhookKeyLabel: "API Key / Bearer Token (אופציונלי)",
    webhookUrlLabel: "כתובת Webhook / Endpoint URL",
    webhookAuto: "שלח אוטומטית את כל המוצרים ל-Webhook בסיום כל סריקה",
    webhookSteps: [
      "פתח אוטומציה חינמית ב-Make.com, Zapier או n8n עם טריגר 'Custom Webhook'.",
      "הדבק כאן את כתובת ה-Webhook וחבר את הצעד הבא ל-TikTok Shop, Google Sheets או כל מערכת ניהול מלאי.",
      "בלחיצה אחת ShelfDrop שולחת JSON מסודר עם שמות, מחירים, תיאורים וקישורי תמונות HTTPS קבועים.",
    ],
    includedBannerTitle: "כבר כלול ופעיל ב-ShelfDrop AI — אין צורך להזין מפתח!",
    includedCatalogDesc:
      "המערכת כבר מריצה עבורך אוטומטית חיפוש תמונות קטלוג מקצועיות (Google Shopping SerpAPI ← Open Beauty Facts ← DuckDuckGo). מלא כאן מפתח רק אם תרצה להשתמש במכסה אישית שלך.",
    includedVisionDesc:
      "מנוע Gemini Vision AI כבר מחובר ופעיל בחשבון שלך אוטומטית. השאר ריק אלא אם תרצה לחבר מפתח Gemini או OpenAI אישי.",
    autoSelectWeb: "החלף אוטומטית את תמונת המוצר לתמונת קטלוג רשמית מהרשת כשנמצאת התאמה אמינה",
    footerNote: "שדות סיסמה ריקים שומרים על הערך שכבר שמור בחשבון.",
    close: "סגור",
    save: "שמור חיבורים",
    enterShopifyDomainErr: "הזן קודם את דומיין החנות ב-Shopify (למשל mystore.myshopify.com).",
  },
};

export const IntegrationsModal: React.FC<Props> = ({
  integrations,
  onClose,
  onUpdated,
}) => {
  const { lang } = useI18n();
  const c = COPY[lang];
  const [tab, setTab] = useState<TabId>("stores");
  const [openGuide, setOpenGuide] = useState<Record<string, boolean>>({});
  const [shopifyOauthEnabled, setShopifyOauthEnabled] = useState(false);

  // Store APIs
  const [shopifyDomain, setShopifyDomain] = useState(integrations.shopify_shop_domain);
  const [shopifyToken, setShopifyToken] = useState("");
  const [shopifyVersion, setShopifyVersion] = useState(integrations.shopify_api_version || "2025-01");
  const [shopifyAuto, setShopifyAuto] = useState(integrations.shopify_auto_publish);

  const [wooUrl, setWooUrl] = useState(integrations.woo_store_url);
  const [wooKey, setWooKey] = useState("");
  const [wooSecret, setWooSecret] = useState("");
  const [wooAuto, setWooAuto] = useState(integrations.woo_auto_publish);

  const [webhookUrl, setWebhookUrl] = useState(integrations.webhook_url);
  const [webhookKey, setWebhookKey] = useState("");
  const [webhookLabel, setWebhookLabel] = useState(
    integrations.webhook_platform_label || "TikTok Shop / Webhook"
  );
  const [webhookAuto, setWebhookAuto] = useState(integrations.webhook_auto_publish);

  // Web Catalog Search APIs
  const [serpKey, setSerpKey] = useState("");
  const [cseKey, setCseKey] = useState("");
  const [cseCx, setCseCx] = useState(integrations.google_cse_cx);
  const [autoSelectWebImg, setAutoSelectWebImg] = useState(integrations.auto_select_web_image);

  // Vision AI APIs
  const [geminiKey, setGeminiKey] = useState("");
  const [geminiModel, setGeminiModel] = useState(integrations.gemini_model || "gemini-3.5-flash");
  const [openaiKey, setOpenaiKey] = useState("");
  const [openaiModel, setOpenaiModel] = useState(integrations.openai_model || "gpt-4o-mini");

  const [saving, setSaving] = useState(false);
  const [oauthConnecting, setOauthConnecting] = useState(false);
  const [testing, setTesting] = useState<Record<string, boolean>>({});
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    api
      .getShopifyOAuthConfig()
      .then((res) => setShopifyOauthEnabled(Boolean(res.enabled)))
      .catch(() => setShopifyOauthEnabled(false));
  }, []);

  const toggleGuide = (id: string) =>
    setOpenGuide((prev) => ({ ...prev, [id]: !prev[id] }));

  const handleShopifyOneClick = async () => {
    if (!shopifyDomain.trim()) {
      setTestResults((prev) => ({
        ...prev,
        shopify: { ok: false, message: c.enterShopifyDomainErr },
      }));
      return;
    }
    setOauthConnecting(true);
    try {
      const res = await api.startShopifyOAuth(shopifyDomain.trim());
      window.location.href = res.authorize_url;
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        shopify: { ok: false, message: err instanceof Error ? err.message : "OAuth start failed" },
      }));
    } finally {
      setOauthConnecting(false);
    }
  };

  const saveAll = async (closeAfter = false) => {
    setSaving(true);
    setSavedBanner(false);
    try {
      const updated = await api.updateIntegrations({
        shopify_shop_domain: shopifyDomain.trim(),
        shopify_access_token: shopifyToken.trim() || undefined,
        shopify_api_version: shopifyVersion.trim() || "2025-01",
        shopify_auto_publish: shopifyAuto,

        woo_store_url: wooUrl.trim(),
        woo_consumer_key: wooKey.trim() || undefined,
        woo_consumer_secret: wooSecret.trim() || undefined,
        woo_auto_publish: wooAuto,

        webhook_url: webhookUrl.trim(),
        webhook_api_key: webhookKey.trim() || undefined,
        webhook_platform_label: webhookLabel.trim() || "TikTok Shop / Webhook",
        webhook_auto_publish: webhookAuto,

        serpapi_api_key: serpKey.trim() || undefined,
        google_cse_api_key: cseKey.trim() || undefined,
        google_cse_cx: cseCx.trim(),
        auto_select_web_image: autoSelectWebImg,

        gemini_api_key: geminiKey.trim() || undefined,
        gemini_model: geminiModel,
        openai_api_key: openaiKey.trim() || undefined,
        openai_model: openaiModel,
      });
      onUpdated(updated);
      setShopifyToken("");
      setWooKey("");
      setWooSecret("");
      setWebhookKey("");
      setSerpKey("");
      setCseKey("");
      setGeminiKey("");
      setOpenaiKey("");
      setSavedBanner(true);
      if (closeAfter) onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (platform: string) => {
    await saveAll(false);
    setTesting((prev) => ({ ...prev, [platform]: true }));
    try {
      const res = await api.testIntegration(platform);
      setTestResults((prev) => ({ ...prev, [platform]: res }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [platform]: { ok: false, message: err instanceof Error ? err.message : "Error" },
      }));
    } finally {
      setTesting((prev) => ({ ...prev, [platform]: false }));
    }
  };

  const renderTestStatus = (platform: string) => {
    const r = testResults[platform];
    if (!r) return null;
    return (
      <div
        className={`mt-2 p-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 ${
          r.ok
            ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
            : "bg-rose-50 border border-rose-200 text-rose-700"
        }`}
      >
        {r.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
        <span>{r.message}</span>
      </div>
    );
  };

  const renderGuideBox = (id: string, steps: string[]) => (
    <div>
      <button
        type="button"
        onClick={() => toggleGuide(id)}
        className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1"
      >
        <HelpCircle className="w-3.5 h-3.5" />
        {c.howToGet}
        {openGuide[id] ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>
      {openGuide[id] && (
        <ol className="mt-2 p-3 rounded-xl bg-white/90 border border-slate-200 text-[11px] text-slate-700 space-y-1.5 list-decimal list-inside leading-relaxed">
          {steps.map((s, idx) => (
            <li key={idx}>{s}</li>
          ))}
        </ol>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <Plug className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">{c.headerTitle}</h2>
              <p className="text-xs text-slate-500">{c.headerSub}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-slate-100 flex flex-wrap gap-2 bg-white">
          {(
            [
              { id: "stores", label: c.tabStores, icon: ShoppingBag },
              { id: "catalog", label: c.tabCatalog, icon: Globe },
              { id: "vision", label: c.tabVision, icon: Cpu },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  tab === item.id
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {savedBanner && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {c.savedMsg}
            </div>
          )}

          {tab === "stores" && (
            <div className="space-y-5">
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 text-xs text-indigo-900 font-medium leading-relaxed">
                {c.noApiHint}
              </div>

              {/* Shopify Card */}
              <div className="p-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-slate-900">{c.shopifyTitle}</span>
                    {integrations.shopify_ready && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        {c.connected}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {shopifyOauthEnabled && (
                      <button
                        type="button"
                        onClick={handleShopifyOneClick}
                        disabled={oauthConnecting}
                        className="text-xs px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 shadow-sm transition"
                      >
                        {oauthConnecting && <Loader2 className="w-3 h-3 animate-spin" />}
                        {c.shopifyOauthBtn}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTest("shopify")}
                      disabled={testing.shopify}
                      className="text-xs px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-700 font-semibold hover:bg-emerald-50 flex items-center gap-1"
                    >
                      {testing.shopify && <Loader2 className="w-3 h-3 animate-spin" />}
                      {c.testBtn}
                    </button>
                  </div>
                </div>

                {renderGuideBox("shopify", c.shopifySteps)}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      {c.shopifyDomainLabel}
                    </label>
                    <input
                      type="text"
                      value={shopifyDomain}
                      onChange={(e) => setShopifyDomain(e.target.value)}
                      placeholder="mystore.myshopify.com"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      {c.shopifyApiVer}
                    </label>
                    <input
                      type="text"
                      value={shopifyVersion}
                      onChange={(e) => setShopifyVersion(e.target.value)}
                      placeholder="2025-01"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                      dir="ltr"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      {c.shopifyTokenLabel}{" "}
                      {integrations.has_shopify_token && (
                        <span className="text-emerald-700 font-mono">
                          ({integrations.shopify_access_token_masked})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={shopifyToken}
                      onChange={(e) => setShopifyToken(e.target.value)}
                      placeholder="shpat_xxxxxxxxxxxxxxxxxxxx"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                      dir="ltr"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shopifyAuto}
                    onChange={(e) => setShopifyAuto(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  {c.shopifyAuto}
                </label>
                {renderTestStatus("shopify")}
              </div>

              {/* WooCommerce Card */}
              <div className="p-4 rounded-2xl border border-violet-200/80 bg-violet-50/30 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-slate-900">WooCommerce REST API</span>
                    {integrations.woo_ready && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-bold">
                        {c.connected}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTest("woocommerce")}
                    disabled={testing.woocommerce}
                    className="text-xs px-3 py-1.5 rounded-lg bg-white border border-violet-300 text-violet-700 font-semibold hover:bg-violet-50 flex items-center gap-1"
                  >
                    {testing.woocommerce && <Loader2 className="w-3 h-3 animate-spin" />}
                    {c.testBtn}
                  </button>
                </div>

                {renderGuideBox("woo", c.wooSteps)}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      {c.wooDomainLabel}
                    </label>
                    <input
                      type="text"
                      value={wooUrl}
                      onChange={(e) => setWooUrl(e.target.value)}
                      placeholder="https://myshop.com"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Consumer Key{" "}
                      {integrations.has_woo_key && (
                        <span className="text-violet-700 font-mono">
                          ({integrations.woo_consumer_key_masked})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={wooKey}
                      onChange={(e) => setWooKey(e.target.value)}
                      placeholder="ck_xxxxxxxxxxxxxxxx"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Consumer Secret{" "}
                      {integrations.has_woo_secret && (
                        <span className="text-violet-700 font-mono">
                          ({integrations.woo_consumer_secret_masked})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={wooSecret}
                      onChange={(e) => setWooSecret(e.target.value)}
                      placeholder="cs_xxxxxxxxxxxxxxxx"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                      dir="ltr"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wooAuto}
                    onChange={(e) => setWooAuto(e.target.checked)}
                    className="w-4 h-4 accent-violet-600 rounded"
                  />
                  {c.wooAuto}
                </label>
                {renderTestStatus("woocommerce")}
              </div>

              {/* TikTok Shop / Custom Webhook Card */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Webhook className="w-4 h-4 text-indigo-600" />
                    <span className="font-extrabold text-sm text-slate-900">{c.webhookTitle}</span>
                    {integrations.webhook_ready && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold">
                        {c.connected}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTest("webhook")}
                    disabled={testing.webhook}
                    className="text-xs px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100 flex items-center gap-1"
                  >
                    {testing.webhook && <Loader2 className="w-3 h-3 animate-spin" />}
                    {c.testBtn}
                  </button>
                </div>

                {renderGuideBox("webhook", c.webhookSteps)}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      {c.webhookNameLabel}
                    </label>
                    <input
                      type="text"
                      value={webhookLabel}
                      onChange={(e) => setWebhookLabel(e.target.value)}
                      placeholder="TikTok Shop / Make"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      {c.webhookKeyLabel}{" "}
                      {integrations.has_webhook_key && (
                        <span className="font-mono text-indigo-700">
                          ({integrations.webhook_api_key_masked})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={webhookKey}
                      onChange={(e) => setWebhookKey(e.target.value)}
                      placeholder="Bearer token / API key"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                      dir="ltr"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      {c.webhookUrlLabel}
                    </label>
                    <input
                      type="url"
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      placeholder="https://hook.eu2.make.com/..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                      dir="ltr"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={webhookAuto}
                    onChange={(e) => setWebhookAuto(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600 rounded"
                  />
                  {c.webhookAuto}
                </label>
                {renderTestStatus("webhook")}
              </div>
            </div>
          )}

          {tab === "catalog" && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1.5 leading-relaxed">
                <div className="font-extrabold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  {c.includedBannerTitle}
                </div>
                <p>{c.includedCatalogDesc}</p>
              </div>

              <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSelectWebImg}
                  onChange={(e) => setAutoSelectWebImg(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600 rounded"
                />
                <span className="text-xs font-bold text-indigo-950">{c.autoSelectWeb}</span>
              </label>

              {/* SerpAPI (Optional BYOK) */}
              <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-sm text-slate-900">
                      SerpAPI (Google Shopping & Packshots)
                    </span>
                    {integrations.has_serpapi_key && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        {c.connected} ({integrations.serpapi_api_key_masked})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTest("serpapi")}
                    disabled={testing.serpapi}
                    className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold flex items-center gap-1"
                  >
                    {testing.serpapi && <Loader2 className="w-3 h-3 animate-spin" />}
                    {c.testBtn}
                  </button>
                </div>
                <input
                  type="password"
                  value={serpKey}
                  onChange={(e) => setSerpKey(e.target.value)}
                  placeholder="Optional: paste your own SerpAPI key..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  dir="ltr"
                />
                {renderTestStatus("serpapi")}
              </div>

              {/* Google CSE (Optional BYOK) */}
              <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-sm text-slate-900">
                      Google Custom Search JSON API
                    </span>
                    {integrations.has_google_cse_key && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        {c.connected}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTest("google_cse")}
                    disabled={testing.google_cse}
                    className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold flex items-center gap-1"
                  >
                    {testing.google_cse && <Loader2 className="w-3 h-3 animate-spin" />}
                    {c.testBtn}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="password"
                    value={cseKey}
                    onChange={(e) => setCseKey(e.target.value)}
                    placeholder="Google API Key (Optional)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    dir="ltr"
                  />
                  <input
                    type="text"
                    value={cseCx}
                    onChange={(e) => setCseCx(e.target.value)}
                    placeholder="Search Engine ID (cx)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    dir="ltr"
                  />
                </div>
                {renderTestStatus("google_cse")}
              </div>
            </div>
          )}

          {tab === "vision" && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1.5 leading-relaxed">
                <div className="font-extrabold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                  {c.includedBannerTitle}
                </div>
                <p>{c.includedVisionDesc}</p>
              </div>

              {/* Gemini Vision */}
              <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-sm text-slate-900">
                      Google Gemini Vision API
                    </span>
                    {integrations.has_gemini_key && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        {c.connected} ({integrations.gemini_api_key_masked})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTest("gemini")}
                    disabled={testing.gemini}
                    className="text-xs px-3 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-700 font-semibold hover:bg-indigo-50 flex items-center gap-1"
                  >
                    {testing.gemini && <Loader2 className="w-3 h-3 animate-spin" />}
                    {c.testBtn}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="password"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    placeholder="Optional: custom Gemini API key..."
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    dir="ltr"
                  />
                  <select
                    value={geminiModel}
                    onChange={(e) => setGeminiModel(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    dir="ltr"
                  >
                    <option value="gemini-3.5-flash">gemini-3.5-flash</option>
                    <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Fast)</option>
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                    <option value="gemini-pro-latest">gemini-pro-latest</option>
                  </select>
                </div>
                {renderTestStatus("gemini")}
              </div>

              {/* OpenAI Vision */}
              <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-sm text-slate-900">
                    OpenAI Vision API (Optional)
                  </span>
                  {integrations.has_openai_key && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                      {c.connected} ({integrations.openai_api_key_masked})
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="password"
                    value={openaiKey}
                    onChange={(e) => setOpenaiKey(e.target.value)}
                    placeholder="sk-..."
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    dir="ltr"
                  />
                  <select
                    value={openaiModel}
                    onChange={(e) => setOpenaiModel(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    dir="ltr"
                  >
                    <option value="gpt-4o-mini">gpt-4o-mini</option>
                    <option value="gpt-4o">gpt-4o</option>
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">{c.footerNote}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              {c.close}
            </button>
            <button
              onClick={() => saveAll(true)}
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {c.save}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
