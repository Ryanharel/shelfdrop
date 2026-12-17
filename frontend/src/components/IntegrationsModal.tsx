import React, { useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Globe,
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
import type { IntegrationsView } from "../types";

interface Props {
  integrations: IntegrationsView;
  onClose: () => void;
  onUpdated: (updated: IntegrationsView) => void;
}

type TabId = "stores" | "catalog" | "vision";

export const IntegrationsModal: React.FC<Props> = ({
  integrations,
  onClose,
  onUpdated,
}) => {
  const [tab, setTab] = useState<TabId>("stores");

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

  const handleShopifyOneClick = async () => {
    if (!shopifyDomain.trim()) {
      setTestResults((prev) => ({
        ...prev,
        shopify: { ok: false, message: "Enter your Shopify store domain first (e.g. mystore.myshopify.com)." },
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
    // Save latest inputs first so test uses current values
    await saveAll(false);
    setTesting((prev) => ({ ...prev, [platform]: true }));
    try {
      const res = await api.testIntegration(platform);
      setTestResults((prev) => ({ ...prev, [platform]: res }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [platform]: { ok: false, message: err instanceof Error ? err.message : "שגיאה" },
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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <Plug className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                חיבורי API והעלאה אוטומטית (פרטי לחשבון שלך)
              </h2>
              <p className="text-xs text-slate-500">
                הזן מפתחות API בנפרד לכל שירות — החיבורים נשמרים רק בחשבון ה-Gmail שלך
              </p>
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
              { id: "stores", label: "חנויות והעלאה אוטומטית (Shopify / Woo / TikTok)", icon: ShoppingBag },
              { id: "catalog", label: "חיפוש קטלוג ותמונות מהרשת (SerpAPI / Google)", icon: Globe },
              { id: "vision", label: "מודלי Vision AI (Gemini / OpenAI)", icon: Cpu },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  tab === t.id
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {savedBanner && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              החיבורים נשמרו בהצלחה לחשבון האישי שלך!
            </div>
          )}

          {tab === "stores" && (
            <div className="space-y-5">
              {/* Shopify Card */}
              <div className="p-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-slate-900">Shopify Admin API (1-Click OAuth or Token)</span>
                    {integrations.shopify_ready && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        Connected
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleShopifyOneClick}
                      disabled={oauthConnecting}
                      className="text-xs px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 shadow-sm transition"
                    >
                      {oauthConnecting && <Loader2 className="w-3 h-3 animate-spin" />}
                      Connect Shopify (1-Click OAuth)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTest("shopify")}
                      disabled={testing.shopify}
                      className="text-xs px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-700 font-semibold hover:bg-emerald-50 flex items-center gap-1"
                    >
                      {testing.shopify && <Loader2 className="w-3 h-3 animate-spin" />}
                      Test
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      דומיין החנות (Shop Domain)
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
                      גרסת API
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
                      Admin Access Token{" "}
                      {integrations.has_shopify_token && (
                        <span className="text-emerald-700 font-mono">
                          (שמור: {integrations.shopify_access_token_masked})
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
                  העלאה אוטומטית ל-Shopify מיד בסיום כל סריקת מדף
                </label>
                {renderTestStatus("shopify")}
              </div>

              {/* WooCommerce Card */}
              <div className="p-4 rounded-2xl border border-violet-200/80 bg-violet-50/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-slate-900">WooCommerce REST API</span>
                    {integrations.woo_ready && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-bold">
                        מחובר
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
                    בדוק חיבור
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      כתובת החנות (Store URL)
                    </label>
                    <input
                      type="text"
                      value={wooUrl}
                      onChange={(e) => setWooUrl(e.target.value)}
                      placeholder="https://myshop.co.il"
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
                  העלאה אוטומטית ל-WooCommerce מיד בסיום כל סריקת מדף
                </label>
                {renderTestStatus("woocommerce")}
              </div>

              {/* TikTok Shop / Custom Webhook Card */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Webhook className="w-4 h-4 text-indigo-600" />
                    <span className="font-extrabold text-sm text-slate-900">
                      TikTok Shop / Make / Zapier / API מותאם אישית
                    </span>
                    {integrations.webhook_ready && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold">
                        מחובר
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
                    בדוק חיבור
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      שם החיבור
                    </label>
                    <input
                      type="text"
                      value={webhookLabel}
                      onChange={(e) => setWebhookLabel(e.target.value)}
                      placeholder="TikTok Shop / n8n"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      API Key / Bearer Token (אופציונלי){" "}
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
                      כתובת Endpoint / Webhook URL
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
                  שלח אוטומטית את כל המוצרים ל-Webhook בסיום כל סריקה
                </label>
                {renderTestStatus("webhook")}
              </div>
            </div>
          )}

          {tab === "catalog" && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200/80 text-xs text-indigo-950 space-y-1.5 leading-relaxed">
                <div className="font-extrabold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  איך המערכת הופכת צילום מדף לקטלוג מקצועי עם תמונות רשמיות מהרשת?
                </div>
                <p>
                  המנוע מפעיל מפל חיפוש בן 4 שכבות: <strong>1. SerpAPI (Google Shopping)</strong>{" "}
                  ← <strong>2. Google Custom Search</strong> ←{" "}
                  <strong>3. Open Beauty Facts (חינם, כולל ברקוד ותכולה)</strong> ←{" "}
                  <strong>4. DuckDuckGo Packshot Search (חינם)</strong>.
                </p>
                <p>
                  להתאמה ברמה מסחרית (תמונות סטודיו לבנות + מחירי שוק + שמות מלאים), מומלץ לחבר{" "}
                  <strong>SerpAPI</strong>.
                </p>
              </div>

              <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSelectWebImg}
                  onChange={(e) => setAutoSelectWebImg(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
                <span className="text-xs font-bold text-emerald-950">
                  החלף אוטומטית את תמונת המוצר לתמונת קטלוג מקצועית מהרשת כשנמצאת התאמה אמינה
                </span>
              </label>

              {/* SerpAPI */}
              <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-extrabold text-sm text-slate-900">
                      SerpAPI (Google Shopping & Packshots)
                    </span>
                    {integrations.has_serpapi_key && (
                      <span className="mr-2 text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        מחובר ({integrations.serpapi_api_key_masked})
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
                    בדוק חיבור
                  </button>
                </div>
                <input
                  type="password"
                  value={serpKey}
                  onChange={(e) => setSerpKey(e.target.value)}
                  placeholder="SerpAPI Private Key..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  dir="ltr"
                />
                {renderTestStatus("serpapi")}
              </div>

              {/* Google CSE */}
              <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-extrabold text-sm text-slate-900">
                      Google Custom Search JSON API
                    </span>
                    {integrations.has_google_cse_key && (
                      <span className="mr-2 text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        מחובר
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
                    בדוק חיבור
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="password"
                    value={cseKey}
                    onChange={(e) => setCseKey(e.target.value)}
                    placeholder="Google API Key"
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
              {/* Gemini Vision */}
              <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-extrabold text-sm text-slate-900">
                      Google Gemini Vision API (מומלץ לזיהוי מותגים, מחירים ושקיות)
                    </span>
                    {integrations.has_gemini_key && (
                      <span className="mr-2 text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        מחובר ({integrations.gemini_api_key_masked})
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
                    בדוק חיבור
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="password"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    placeholder="AIzaSy..."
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
                    OpenAI Vision API (אופציונלי)
                  </span>
                  {integrations.has_openai_key && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                      שמור ({integrations.openai_api_key_masked})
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
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            מפתחות ריקים שומרים על הערך הקיים בחשבון
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              סגור
            </button>
            <button
              onClick={() => saveAll(true)}
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              שמור חיבורים
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
