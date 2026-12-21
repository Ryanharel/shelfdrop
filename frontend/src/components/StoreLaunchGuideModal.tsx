import React from "react";
import {
  CheckCircle2,
  ExternalLink,
  Rocket,
  ShoppingBag,
  Sparkles,
  Store,
  X,
} from "lucide-react";
import { useI18n, type Lang } from "../i18n";

interface Props {
  onClose: () => void;
  onOpenMyStore: () => void;
  onOpenApis: () => void;
}

interface ChannelItem {
  name: string;
  region: string;
  badge: string;
  featured?: boolean;
  steps: string[];
  links: { label: string; url: string }[];
  action?: "my_store" | "apis";
}

const GUIDE_DATA: Record<
  Lang,
  {
    title: string;
    subtitle: string;
    btnInstant: string;
    btnApis: string;
    channels: ChannelItem[];
  }
> = {
  en: {
    title: "How to Sell & Upload Your Products — Step-by-Step Guide",
    subtitle: "No store yet? Pick any channel below to start selling your scanned products in minutes.",
    btnInstant: "Open My Instant Shop Now",
    btnApis: "Connect Store API",
    channels: [
      {
        name: "ShelfDrop Instant Shop (No Store Needed!)",
        region: "US • Thailand • Global",
        badge: "Easiest • 60 Seconds",
        featured: true,
        steps: [
          "Open 'My Store & Orders' to customize your permanent shop link (shelfdropai.xyz/s/your-brand).",
          "Add your Stripe Payment Link (US), Thai PromptPay ID, LINE ID, or WhatsApp number.",
          "Share the link in your TikTok / Instagram bio — every scanned product appears automatically and customer orders land in your dashboard.",
        ],
        links: [],
        action: "my_store",
      },
      {
        name: "Shopify (Auto-Upload API or 1-Click CSV)",
        region: "US & Global",
        badge: "Auto-Upload",
        steps: [
          "Option A (Automatic API): Open 'Connect Stores & APIs' → paste your mystore.myshopify.com domain & Admin Access Token → click 'Publish to Shopify'.",
          "Option B (Zero Setup CSV): Click 'Shopify CSV' in ShelfDrop → open Shopify Admin → Products → Import → upload the CSV file.",
          "Titles, descriptions, adjusted prices, and permanent HTTPS product images import automatically.",
        ],
        links: [{ label: "Start Shopify ($1/mo trial)", url: "https://www.shopify.com/free-trial" }],
        action: "apis",
      },
      {
        name: "TikTok Shop (US & Thailand)",
        region: "US & Thailand",
        badge: "Viral Sales",
        steps: [
          "Open a free Seller account on TikTok Shop US or TikTok Shop Thailand.",
          "Connect a Make.com / Zapier Webhook under 'Connect Stores & APIs' OR import our exported catalog file in Seller Center.",
          "Use the ready-made TikTok captions & hashtags generated automatically on every product card.",
        ],
        links: [
          { label: "TikTok Shop US", url: "https://seller-us.tiktok.com/" },
          { label: "TikTok Shop Thailand", url: "https://seller-th.tiktok.com/" },
        ],
        action: "apis",
      },
      {
        name: "eBay US & Amazon Seller Central",
        region: "United States",
        badge: "US Marketplaces",
        steps: [
          "eBay US: Click 'eBay US CSV' → go to eBay Seller Hub → Reports → Uploads → Upload template.",
          "Amazon US: Click 'Amazon CSV' (includes EAN/UPC barcode & 3 auto bullet points) → Seller Central → Catalog → Add Products via Upload.",
          "Tip: Branded items on Amazon may require brand approval; eBay & Instant Shop have zero approval wait.",
        ],
        links: [
          { label: "eBay Seller Hub", url: "https://www.ebay.com/sh/ovw" },
          { label: "Amazon Seller Central", url: "https://sell.amazon.com/" },
        ],
      },
      {
        name: "Shopee & Lazada (Thailand) + WooCommerce",
        region: "Thailand & WordPress",
        badge: "Mass Upload",
        steps: [
          "Shopee / Lazada TH: Click 'Shopee / Lazada CSV' → go to Seller Centre → Mass Upload and upload the file with THB prices & web packshots.",
          "WooCommerce: Paste your Consumer Key & Secret under 'Connect Stores & APIs' for 1-click API publish, or import 'Woo CSV' in WordPress → Products → Import.",
        ],
        links: [
          { label: "Shopee TH Seller", url: "https://seller.shopee.co.th/" },
          { label: "Lazada TH Seller", url: "https://sellercenter.lazada.co.th/" },
        ],
        action: "apis",
      },
    ],
  },
  th: {
    title: "คู่มือเปิดร้านและอัปโหลดสินค้าแบบทีละขั้นตอน",
    subtitle: "ยังไม่มีร้านค้าออนไลน์ใช่ไหม? เลือกช่องทางด้านล่างเพื่อเริ่มขายสินค้าที่สแกนไว้ได้ทันที",
    btnInstant: "เปิดหน้าร้านสำเร็จรูปของฉัน",
    btnApis: "เชื่อมต่อ API ร้านค้า",
    channels: [
      {
        name: "หน้าร้านสำเร็จรูป ShelfDrop (ไม่ต้องสร้างเว็บเอง!)",
        region: "ไทย • สหรัฐฯ • ทั่วโลก",
        badge: "ง่ายที่สุด • 60 วินาที",
        featured: true,
        steps: [
          "เปิดแท็บ 'ร้านของฉัน & ออเดอร์' เพื่อตั้งชื่อร้านและลิงก์ถาวร (shelfdropai.xyz/s/ชื่อร้านของคุณ)",
          "ใส่เบอร์พร้อมเพย์ (PromptPay), LINE ID หรือ WhatsApp เพื่อให้ลูกค้าสั่งซื้อได้ทันที",
          "นำลิงก์ไปวางหน้าโปรไฟล์ TikTok / Facebook / IG สินค้าที่สแกนจะขึ้นขายอัตโนมัติพร้อมระบบรับออเดอร์",
        ],
        links: [],
        action: "my_store",
      },
      {
        name: "Shopee & Lazada ประเทศไทย (อัปโหลดไฟล์ชุดเดียว)",
        region: "ประเทศไทย",
        badge: "ยอดนิยมในไทย",
        steps: [
          "กดปุ่ม 'Shopee / Lazada CSV' ในหน้าสตูดิโอเพื่อดาวน์โหลดไฟล์สินค้าพร้อมราคาบาทและลิงก์ภาพสินค้า",
          "เข้าสู่ Shopee หรือ Lazada Seller Centre → เมนู อัปโหลดสินค้าแบบชุด (Mass Upload)",
          "อัปโหลดไฟล์ CSV สินค้าทั้งหมดจะถูกนำเข้าทันทีในไม่กี่วินาที",
        ],
        links: [
          { label: "Shopee TH Seller", url: "https://seller.shopee.co.th/" },
          { label: "Lazada TH Seller", url: "https://sellercenter.lazada.co.th/" },
        ],
      },
      {
        name: "TikTok Shop ประเทศไทย & สหรัฐฯ",
        region: "ไทย & สหรัฐฯ",
        badge: "ขายไวสายโซเชียล",
        steps: [
          "สมัครบัญชีผู้ขายฟรีที่ TikTok Shop Seller Center",
          "เชื่อมต่อ Make.com / Webhook ในเมนู 'เชื่อมต่อ API' หรือนำเข้าไฟล์แคตตาล็อกสินค้า",
          "คัดลอกแคปชั่นและแฮชแท็ก TikTok ที่ AI เขียนให้พร้อมใช้งานในทุกการ์ดสินค้า",
        ],
        links: [
          { label: "TikTok Shop TH", url: "https://seller-th.tiktok.com/" },
          { label: "TikTok Shop US", url: "https://seller-us.tiktok.com/" },
        ],
        action: "apis",
      },
      {
        name: "Shopify & WooCommerce (อัปโหลดอัตโนมัติผ่าน API)",
        region: "ทั่วโลก",
        badge: "อัปโหลดอัตโนมัติ",
        steps: [
          "เปิดเมนู 'เชื่อมต่อ API ร้านค้า' แล้วกรอกโดเมนร้าน + API Token ของ Shopify หรือ WooCommerce",
          "กดปุ่ม 'อัปโหลดขึ้น Shopify / WooCommerce' สินค้า ภาพสตูดิโอ และราคาจะถูกส่งขึ้นร้านทันที",
          "หรือดาวน์โหลดไฟล์ 'Shopify CSV' / 'Woo CSV' เพื่อนำเข้าด้วยตนเองโดยไม่ต้องตั้งค่า API",
        ],
        links: [{ label: "ทดลองเปิดร้าน Shopify", url: "https://www.shopify.com/free-trial" }],
        action: "apis",
      },
      {
        name: "eBay US & Amazon Seller Central",
        region: "ตลาดสหรัฐฯ",
        badge: "ขายต่างประเทศ",
        steps: [
          "eBay US: กด 'eBay US CSV' → อัปโหลดที่ eBay Seller Hub → Reports → Uploads",
          "Amazon US: กด 'Amazon CSV' (มีบาร์โค้ด EAN/UPC และ 3 จุดเด่นอัตโนมัติ) → อัปโหลดใน Seller Central",
        ],
        links: [
          { label: "eBay Seller Hub", url: "https://www.ebay.com/sh/ovw" },
          { label: "Amazon Seller Central", url: "https://sell.amazon.com/" },
        ],
      },
    ],
  },
  he: {
    title: "מדריך צעד-אחר-צעד: איך מתחברים לחנות ומעלים מוצרים?",
    subtitle: "אין לך עדיין חנות אונליין? בחר את הדרך הנוחה לך והתחל למכור את המוצרים שסרקת תוך דקות.",
    btnInstant: "פתח את החנות המובנית שלי עכשיו",
    btnApis: "חבר חנות ב-API עכשיו",
    channels: [
      {
        name: "חנות מובנית ב-ShelfDrop (ללא צורך בחנות חיצונית!)",
        region: "ארה״ב • תאילנד • ישראל • עולמי",
        badge: "הכי קל • תוך 60 שניות",
        featured: true,
        steps: [
          "עבור ללשונית 'החנות וההזמנות שלי' ובחר שם וקישור קבוע לחנות שלך (shelfdropai.xyz/s/your-brand).",
          "הזן מספר WhatsApp, קישור תשלום Stripe, או LINE / PromptPay — ושמור.",
          "שתף את הקישור בטיקטוק, באינסטגרם או בווטסאפ: כל המוצרים שסרקת מופיעים אוטומטית עם עגלת קניות וטופס הזמנה שמגיע ישירות ללוח הבקרה שלך.",
        ],
        links: [],
        action: "my_store",
      },
      {
        name: "Shopify (העלאה אוטומטית ב-API או ייצוא CSV)",
        region: "ארה״ב ועולמי",
        badge: "העלאה ישירה",
        steps: [
          "דרך א׳ (אוטומטית ב-API): לחץ 'חיבורי חנויות ו-API' ← הדבק את כתובת החנות (mystore.myshopify.com) ואת ה-Admin Token ← לחץ 'העלה ל-Shopify'.",
          "דרך ב׳ (קובץ מוכן ללא API): לחץ 'Shopify CSV' ← היכנס ב-Shopify ל-Products ← Import ← העלה את הקובץ.",
          "השמות, התיאורים, המחירים אחרי ההתאמה (±%) והתמונות (קישורי HTTPS קבועים) עולים אוטומטית.",
        ],
        links: [{ label: "פתיחת חנות Shopify ($1 לחודש ניסיון)", url: "https://www.shopify.com/free-trial" }],
        action: "apis",
      },
      {
        name: "TikTok Shop (ארה״ב ותאילנד)",
        region: "ארה״ב ותאילנד",
        badge: "מכירות ויראליות",
        steps: [
          "פתח חשבון מוכר חינמי ב-TikTok Shop US או TikTok Shop Thailand.",
          "חבר Webhook דרך Make.com / Zapier ב'חיבורי חנויות ו-API', או ייבא את קובץ הקטלוג במרכז המוכרים.",
          "השתמש בכיתובים ובהאשטאגים המוכנים לטיקטוק שה-AI יצר בכל כרטיס מוצר.",
        ],
        links: [
          { label: "מרכז המוכרים TikTok US", url: "https://seller-us.tiktok.com/" },
          { label: "מרכז המוכרים TikTok תאילנד", url: "https://seller-th.tiktok.com/" },
        ],
        action: "apis",
      },
      {
        name: "eBay ארה״ב ו-Amazon Seller Central",
        region: "ארה״ב",
        badge: "זירות מסחר גדולות",
        steps: [
          "eBay US: לחץ 'eBay US CSV' ← היכנס ל-eBay Seller Hub ← Reports ← Uploads והעלה את הקובץ (כותרות מוגבלות אוטומטית ל-80 תווים).",
          "Amazon US: לחץ 'Amazon CSV' (כולל ברקוד EAN/UPC ו-3 נקודות מפתח) ← Seller Central ← Add Products via Upload.",
          "טיפ: באמזון מותגים מוכרים דורשים לעיתים אישור מותג (Ungating); ב-eBay ובחנות המובנית אפשר למכור מיד ללא המתנה.",
        ],
        links: [
          { label: "eBay Seller Hub", url: "https://www.ebay.com/sh/ovw" },
          { label: "Amazon Seller Central", url: "https://sell.amazon.com/" },
        ],
      },
      {
        name: "WooCommerce + Shopee & Lazada (תאילנד)",
        region: "וורדפרס ותאילנד",
        badge: "העלאה גורפת",
        steps: [
          "WooCommerce: הכנס Consumer Key ו-Secret ב'חיבורי חנויות ו-API' להעלאה בלחיצה, או ייבא 'Woo CSV' דרך WordPress ← Products ← Import.",
          "Shopee / Lazada TH: לחץ 'Shopee / Lazada CSV' ← העלה ישירות ב-Seller Centre ← Mass Upload עם מחירי באט ותמונות קטלוג.",
        ],
        links: [
          { label: "Shopee TH Seller", url: "https://seller.shopee.co.th/" },
          { label: "Lazada TH Seller", url: "https://sellercenter.lazada.co.th/" },
        ],
        action: "apis",
      },
    ],
  },
};

export const StoreLaunchGuideModal: React.FC<Props> = ({
  onClose,
  onOpenMyStore,
  onOpenApis,
}) => {
  const { lang } = useI18n();
  const data = GUIDE_DATA[lang];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">{data.title}</h2>
              <p className="text-xs text-slate-500">{data.subtitle}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.channels.map((ch) => (
            <div
              key={ch.name}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                ch.featured
                  ? "md:col-span-2 bg-indigo-50/60 border-indigo-200"
                  : "bg-white border-slate-200"
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                    {ch.featured ? (
                      <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                    ) : (
                      <ShoppingBag className="w-4 h-4 text-slate-600 shrink-0" />
                    )}
                    {ch.name}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {ch.region}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                      {ch.badge}
                    </span>
                  </div>
                </div>

                <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
                  {ch.steps.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{st}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {ch.action === "my_store" && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenMyStore();
                    }}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Store className="w-3.5 h-3.5" />
                    {data.btnInstant}
                  </button>
                )}
                {ch.action === "apis" && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenApis();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    {data.btnApis}
                  </button>
                )}
                {ch.links.map((lk) => (
                  <a
                    key={lk.url}
                    href={lk.url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-indigo-700 text-xs font-bold inline-flex items-center gap-1"
                  >
                    {lk.label}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
