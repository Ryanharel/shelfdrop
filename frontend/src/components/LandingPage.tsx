import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Mail,
  Pause,
  Play,
} from "lucide-react";
import { api } from "../api";
import {
  LanguageSwitcher,
  formatPlanPrice,
  getPlanLocalized,
  useI18n,
} from "../i18n";
import type { PricingPlan } from "../types";
import { InstallPwaButton } from "./InstallPwaButton";
import { LiveDemoModal } from "./LiveDemoModal";

interface Props {
  onStartAuth: () => void;
}

const FALLBACK_PLANS: PricingPlan[] = [
  {
    id: "credits_100",
    name: "Starter Pack",
    subtitle: "One-time payment. Credits never expire.",
    billing_type: "one_time",
    credits: 100,
    price_usd: 9.9,
    price_thb: 349,
    price_ils: 39,
    badge: "",
    features: [
      "100 product uploads to stores or CSV exports",
      "Unlimited shelf scans, pay only when publishing",
      "Official web photos, SKU builder, and bulk ±% pricing",
      "Credits never expire",
    ],
  },
  {
    id: "credits_500",
    name: "Business Pack",
    subtitle: "Best value at $0.07 per product.",
    billing_type: "one_time",
    credits: 500,
    price_usd: 34.9,
    price_thb: 1190,
    price_ils: 129,
    badge: "Most popular",
    features: [
      "500 product uploads to Shopify, Whatnot, Shopee, Lazada, eBay & Amazon",
      "Direct 1-click Shopify, WooCommerce, Shopee & TikTok Shop API sync",
      "Google Lens visual match, apparel studio cutouts & saved presets",
      "Live-show #1/#2 title numbering and phone-to-desktop handoff",
    ],
  },
  {
    id: "pro_monthly",
    name: "Pro Monthly",
    subtitle: "For high-volume resellers and sourcing teams.",
    billing_type: "monthly",
    credits: 1500,
    price_usd: 29.9,
    price_thb: 990,
    price_ils: 119,
    badge: "High volume",
    features: [
      "1,500 product uploads every month",
      "Parallel batch scanning with iPhone HEIC conversion and WakeLock",
      "Cross-device sequential SKU counter and cost/bin profit tracking",
      "Cancel anytime",
    ],
  },
];

const SHOWCASE_COPY = {
  en: {
    guideLink: "Seller Guide",
    tryDemo: "Try live demo",
    marginLabel: "Adjust margin",
    shelfTag: "Shelf tag",
    sellLabel: "Sell price",
    profitLabel: "Profit",
    showcaseTitle: "Every stage from shelf photo to live online store",
    pauseLabel: "Pause slideshow",
    playLabel: "Resume slideshow",
    tabs: [
      {
        id: "detect",
        shortLabel: "1. Scan Shelf",
        label: "1. Shelf detection & OCR",
        src: "/showcase/step1-shelf-detect.jpg",
        caption: "Vision AI separates every item on the shelf and reads retail price tags.",
      },
      {
        id: "cards",
        shortLabel: "2. Catalog & Profit",
        label: "2. Enriched catalog cards",
        src: "/showcase/step2-catalog-cards.jpg",
        caption: "Cropped packshots, official web galleries, SKUs, and live net profit per item.",
      },
      {
        id: "sku",
        shortLabel: "3. SKU & Presets",
        label: "3. SKU Builder & Presets",
        src: "/showcase/step3-sku-presets.jpg",
        caption: "Custom SKU tokens, saved store policies, and #1/#2 live-show title numbering.",
      },
      {
        id: "csv",
        shortLabel: "4. Store CSV",
        label: "4. Excel & Store CSV",
        src: "/showcase/step4-excel-csv.jpg",
        caption: "UTF-8 CSV with SKUs, costs, prices, profit, and HTTPS image URLs.",
      },
      {
        id: "live",
        shortLabel: "5. Live Store",
        label: "5. Live published store result",
        src: "/showcase/step5-store-published.jpg",
        caption: "Finished product pages published live on Shopify, Whatnot, Shopee, Lazada, eBay & Amazon.",
      },
    ],
  },
  th: {
    guideLink: "คู่มือผู้ขาย",
    tryDemo: "ดูตัวอย่างจริง",
    marginLabel: "ปรับกำไร",
    shelfTag: "ป้ายราคา",
    sellLabel: "ราคาขาย",
    profitLabel: "กำไร",
    showcaseTitle: "ครบทุกขั้นตอน ตั้งแต่ถ่ายชั้นวางจนขึ้นขายจริงบนร้านออนไลน์",
    pauseLabel: "หยุดเลื่อนภาพ",
    playLabel: "เล่นภาพต่อ",
    tabs: [
      {
        id: "detect",
        shortLabel: "1. สแกนชั้นวาง",
        label: "1. แยกสินค้าและอ่านป้ายราคา",
        src: "/showcase/step1-shelf-detect.jpg",
        caption: "Vision AI แยกสินค้าทีละชิ้นและอ่านราคาป้ายอัตโนมัติ",
      },
      {
        id: "cards",
        shortLabel: "2. แคตตาล็อก & กำไร",
        label: "2. การ์ดสินค้าพร้อมกำไรสุทธิ",
        src: "/showcase/step2-catalog-cards.jpg",
        caption: "ภาพสินค้า รหัส SKU ต้นทุน ราคาขาย และกำไรสุทธิ",
      },
      {
        id: "sku",
        shortLabel: "3. SKU & พรีเซ็ต",
        label: "3. ตัวสร้าง SKU และพรีเซ็ต",
        src: "/showcase/step3-sku-presets.jpg",
        caption: "ตั้งรูปแบบ SKU พรีเซ็ตร้านค้า และใส่เลข #1/#2 สำหรับไลฟ์สด",
      },
      {
        id: "csv",
        shortLabel: "4. ไฟล์ CSV",
        label: "4. ไฟล์ Excel / CSV พร้อมอัปโหลด",
        src: "/showcase/step4-excel-csv.jpg",
        caption: "รองรับภาษาไทยใน Excel พร้อมนำเข้า Shopee, Lazada, Shopify และ Whatnot",
      },
      {
        id: "live",
        shortLabel: "5. ขึ้นขายจริง",
        label: "5. ผลลัพธ์หน้าร้านออนไลน์ที่พร้อมขาย",
        src: "/showcase/step5-store-published.jpg",
        caption: "หน้าสินค้าจริงพร้อมภาพหลายมุม คำอธิบาย ราคา และปุ่มสั่งซื้อขึ้นขายได้ทุกช่องทาง",
      },
    ],
  },
  he: {
    guideLink: "מדריך למוכר",
    tryDemo: "נסה הדגמה חיה",
    marginLabel: "אחוז רווח",
    shelfTag: "תווית מדף",
    sellLabel: "מחיר מכירה",
    profitLabel: "רווח",
    showcaseTitle: "כל שלב מצילום מדף ועד דף מוצר חי ומוכן למכירה בחנות",
    pauseLabel: "השהה החלפת תמונות",
    playLabel: "המשך החלפת תמונות",
    tabs: [
      {
        id: "detect",
        shortLabel: "1. סריקת מדף",
        label: "1. זיהוי מוצרים ו-OCR",
        src: "/showcase/step1-shelf-detect.jpg",
        caption: "Vision AI מזהה כל פריט על המדף וקורא את המחיר מהתווית.",
      },
      {
        id: "cards",
        shortLabel: "2. קטלוג ורווח",
        label: "2. כרטיסי קטלוג ורווח נקי",
        src: "/showcase/step2-catalog-cards.jpg",
        caption: "תמונות חתוכות ורשמיות מהרשת, SKU, עלות ומחיר מכירה.",
      },
      {
        id: "sku",
        shortLabel: "3. SKU ותבניות",
        label: "3. בונה SKU ותבניות",
        src: "/showcase/step3-sku-presets.jpg",
        caption: "מק״ט אוטומטי עם מונה רץ, תבניות משלוח ומספור #1/#2 לשידורי לייב.",
      },
      {
        id: "csv",
        shortLabel: "4. קובץ CSV",
        label: "4. קובץ Excel ו-CSV לחנויות",
        src: "/showcase/step4-excel-csv.jpg",
        caption: "קובץ מוכן לייבוא ל-Shopify, Whatnot, Shopee, Lazada, eBay ו-Amazon.",
      },
      {
        id: "live",
        shortLabel: "5. תוצאה בחנות",
        label: "5. התוצאה הסופית: דף מוצר חי בחנות",
        src: "/showcase/step5-store-published.jpg",
        caption: "דפי מוצר מוכנים למכירה ב-Shopify, Whatnot, Shopee, Lazada, eBay ו-Amazon עם תמונות, תיאור ומחיר.",
      },
    ],
  },
} as const;

export const LandingPage: React.FC<Props> = ({ onStartAuth }) => {
  const { lang, t } = useI18n();
  const [plans, setPlans] = useState<PricingPlan[]>(FALLBACK_PLANS);
  const [demoMargin, setDemoMargin] = useState<number>(35);
  const [heroSlide, setHeroSlide] = useState<number>(0);
  const [heroPaused, setHeroPaused] = useState<boolean>(false);
  const [heroHovered, setHeroHovered] = useState<boolean>(false);
  const [activeShot, setActiveShot] = useState<number>(4);
  const [showLiveDemo, setShowLiveDemo] = useState<boolean>(false);
  const sc = SHOWCASE_COPY[lang];
  const slideCount = sc.tabs.length;

  useEffect(() => {
    api
      .getPublicPlans()
      .then((res) => {
        if (res.plans?.length) setPlans(res.plans);
      })
      .catch(() => {});
  }, []);

  // Smooth auto-rotating hero outcome slideshow (pauses on hover or manual pause)
  useEffect(() => {
    if (heroPaused || heroHovered) return;
    const timer = window.setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % slideCount);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [heroPaused, heroHovered, slideCount]);

  const stepHero = (delta: number) => {
    setHeroSlide((prev) => (prev + delta + slideCount) % slideCount);
  };

  const shelfThb = 169;
  const costUsd = 5.07;
  const sellNum =
    lang === "th"
      ? Math.round(shelfThb * (1 + demoMargin / 100))
      : Number((costUsd * (1 + demoMargin / 100)).toFixed(2));
  const shelfDisplay = lang === "th" ? `฿${shelfThb}` : `$${costUsd.toFixed(2)}`;
  const sellDisplay = lang === "th" ? `฿${sellNum}` : `$${sellNum.toFixed(2)}`;
  const profitDisplay =
    lang === "th" ? `+฿${sellNum - shelfThb}` : `+$${(sellNum - costUsd).toFixed(2)}`;

  const currentHeroTab = sc.tabs[heroSlide];

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111315]">
      {/* Studio Navbar */}
      <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#111315]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-[10px] bg-[#111315] text-white flex items-center justify-center">
              <Camera className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <span className="font-semibold text-base tracking-tight text-[#111315]">
              ShelfDrop <span className="text-[#78808A] font-medium">AI</span>
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#4B525A]">
            <a href="#showcase" className="hover:text-[#111315] transition-colors">
              {t.navHow}
            </a>
            <a href="#features" className="hover:text-[#111315] transition-colors">
              {t.navFeatures}
            </a>
            <a href="#pricing" className="hover:text-[#111315] transition-colors">
              {t.navPricing}
            </a>
            <a href="/guide" className="hover:text-[#111315] transition-colors flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
              {sc.guideLink}
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            <button
              onClick={onStartAuth}
              className="hidden md:inline-flex px-2.5 py-2 text-sm font-medium text-[#4B525A] hover:text-[#111315] transition-colors"
            >
              {t.navLogin}
            </button>
            <button
              onClick={onStartAuth}
              className="min-h-[40px] px-4 rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white text-sm font-medium transition-colors"
            >
              {t.navStartFree}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section — Auto-Rotating Full Outcome Showcase */}
      <section className="pt-10 pb-14 sm:pt-16 sm:pb-20 border-b border-[#111315]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-5">
            <h1 className="text-4xl sm:text-5xl font-semibold leading-[1.1] tracking-tight text-[#111315]">
              {t.heroTitle1} <span className="text-[#C93D1D]">{t.heroTitle2}</span>
            </h1>

            <p className="text-base sm:text-lg text-[#4B525A] max-w-xl leading-relaxed">
              {t.heroDesc}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={onStartAuth}
                className="min-h-[48px] px-6 rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white font-medium text-sm sm:text-base flex items-center gap-2 transition-colors"
              >
                <Camera className="w-4 h-4" strokeWidth={1.75} />
                <span>{t.heroCtaPrimary}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLiveDemo(true)}
                className="min-h-[48px] px-5 rounded-[10px] border border-[#111315]/20 bg-white hover:bg-[#F3F2EE] text-[#111315] font-medium text-sm flex items-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4" strokeWidth={1.75} />
                <span>{sc.tryDemo}</span>
              </button>
              <InstallPwaButton variant="hero" />
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs sm:text-sm text-[#4B525A]">
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[#15803D]" strokeWidth={1.75} />
                {t.heroBullet1}
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[#15803D]" strokeWidth={1.75} />
                {t.heroBullet2}
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[#15803D]" strokeWidth={1.75} />
                {t.heroBullet3}
              </span>
            </div>
          </div>

          {/* Right: Auto-Rotating 5-Stage Result Showcase (Detection -> Catalog -> SKU -> CSV -> Live Store) */}
          <div className="lg:col-span-7">
            <div
              onMouseEnter={() => setHeroHovered(true)}
              onMouseLeave={() => setHeroHovered(false)}
              className="bg-white rounded-[16px] border border-[#111315]/10 overflow-hidden shadow-[0_1px_3px_rgba(17,19,21,0.04),0_12px_28px_rgba(17,19,21,0.05)]"
            >
              {/* Top stage header & manual controls */}
              <div className="px-4 py-3 bg-[#F3F2EE] border-b border-[#111315]/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-[#111315] truncate">
                    {currentHeroTab.label}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0" dir="ltr">
                  <span className="text-xs font-mono-num text-[#78808A] me-1.5">
                    {heroSlide + 1}/{slideCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => stepHero(-1)}
                    aria-label="Previous slide"
                    className="p-1.5 rounded-[8px] bg-white border border-[#111315]/10 text-[#111315] hover:bg-[#FAF9F6] transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroPaused((p) => !p)}
                    aria-label={heroPaused ? sc.playLabel : sc.pauseLabel}
                    className="p-1.5 rounded-[8px] bg-white border border-[#111315]/10 text-[#111315] hover:bg-[#FAF9F6] transition-colors"
                  >
                    {heroPaused ? (
                      <Play className="w-3.5 h-3.5" />
                    ) : (
                      <Pause className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => stepHero(1)}
                    aria-label="Next slide"
                    className="p-1.5 rounded-[8px] bg-white border border-[#111315]/10 text-[#111315] hover:bg-[#FAF9F6] transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Rotating Result Image Stage (fixed aspect ratio so zero layout shift!) */}
              <div className="relative aspect-[1200/760] bg-[#FAF9F6] overflow-hidden border-b border-[#111315]/10">
                {sc.tabs.map((tab, idx) => (
                  <img
                    key={tab.id}
                    src={tab.src}
                    alt={tab.caption}
                    className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                      idx === heroSlide ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
                    }`}
                  />
                ))}
              </div>

              {/* Caption + Clickable 5-Stage Selector Pills */}
              <div className="px-4 py-3 bg-[#FAF9F6] border-b border-[#111315]/10 space-y-2.5">
                <p className="text-xs sm:text-sm text-[#4B525A]">{currentHeroTab.caption}</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {sc.tabs.map((tab, idx) => {
                    const active = idx === heroSlide;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setHeroSlide(idx);
                          setHeroPaused(true);
                        }}
                        className={`px-2 py-1.5 rounded-[8px] text-[11px] font-medium truncate border transition-colors ${
                          active
                            ? "bg-[#111315] border-[#111315] text-white"
                            : "bg-white border-[#111315]/10 text-[#4B525A] hover:text-[#111315]"
                        }`}
                        title={tab.label}
                      >
                        {tab.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Live Margin Bar */}
              <div className="px-4 py-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-5 text-xs">
                  <div>
                    <div className="text-[#78808A]">{sc.shelfTag}</div>
                    <div className="font-mono-num text-sm font-semibold text-[#111315]">
                      {shelfDisplay}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#78808A]">{sc.sellLabel}</div>
                    <div className="font-mono-num text-sm font-semibold text-[#111315]">
                      {sellDisplay}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#78808A]">{sc.profitLabel}</div>
                    <div className="font-mono-num text-sm font-semibold text-[#15803D]">
                      {profitDisplay}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[#78808A] me-1">{sc.marginLabel}</span>
                  {[20, 35, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setDemoMargin(pct)}
                      className={`min-h-[34px] px-3 rounded-[8px] text-xs font-mono-num font-medium border transition-colors ${
                        demoMargin === pct
                          ? "bg-[#111315] border-[#111315] text-white"
                          : "bg-white border-[#111315]/15 text-[#4B525A] hover:border-[#111315]/40"
                      }`}
                    >
                      +{pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Channels Strip */}
      <section className="border-b border-[#111315]/10 bg-[#F3F2EE] py-4">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-xs sm:text-sm font-medium text-[#4B525A]">
          <span>Shopify</span>
          <span>Whatnot CSV</span>
          <span>Shopee &amp; Lazada TH</span>
          <span>TikTok Shop</span>
          <span>eBay &amp; Amazon</span>
          <span>WooCommerce</span>
        </div>
      </section>

      {/* 5-Stage Detailed Visual Walkthrough (Defaults to #5 Live Store Result) */}
      <section id="showcase" className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111315] max-w-xl">
            {sc.showcaseTitle}
          </h2>
          <a
            href="/guide"
            className="text-sm font-medium text-[#C93D1D] hover:underline flex items-center gap-1.5 shrink-0"
          >
            <BookOpen className="w-4 h-4" strokeWidth={1.75} />
            {sc.guideLink}
          </a>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {sc.tabs.map((tab, i) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveShot(i)}
              className={`px-3.5 py-2.5 rounded-[10px] text-xs sm:text-sm font-medium text-start border transition-colors ${
                activeShot === i
                  ? "bg-[#111315] border-[#111315] text-white"
                  : "bg-white border-[#111315]/10 text-[#4B525A] hover:text-[#111315]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="bg-white rounded-[16px] border border-[#111315]/10 overflow-hidden">
          <img
            src={sc.tabs[activeShot].src}
            alt={sc.tabs[activeShot].caption}
            className="w-full h-auto block"
            loading="lazy"
          />
          <div className="px-5 py-3.5 bg-[#FAF9F6] border-t border-[#111315]/10 text-sm text-[#4B525A]">
            {sc.tabs[activeShot].caption}
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="features" className="py-14 sm:py-20 border-t border-[#111315]/10 max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111315] max-w-2xl">
          {t.featuresTitle}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            { title: t.f1Title, desc: t.f1Desc },
            { title: t.f2Title, desc: t.f2Desc },
            { title: t.f3Title, desc: t.f3Desc },
            { title: t.f4Title, desc: t.f4Desc },
            { title: t.f5Title, desc: t.f5Desc },
            { title: t.f6Title, desc: t.f6Desc },
          ].map((f) => (
            <div
              key={f.title}
              className="p-6 rounded-[14px] border border-[#111315]/10 bg-white space-y-2"
            >
              <h3 className="font-semibold text-base text-[#111315]">{f.title}</h3>
              <p className="text-sm text-[#4B525A] leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-16 sm:py-20 bg-[#F3F2EE] border-t border-[#111315]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111315]">
              {t.pricingTitle}
            </h2>
            <p className="text-[#4B525A] text-sm sm:text-base">{t.pricingSub}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-5xl">
            {plans.map((plan) => {
              const isPopular = plan.id === "credits_500";
              const loc = getPlanLocalized(plan, lang);
              return (
                <div
                  key={plan.id}
                  className={`rounded-[16px] p-6 flex flex-col justify-between gap-6 ${
                    isPopular
                      ? "bg-[#111315] text-white border border-[#111315]"
                      : "bg-white border border-[#111315]/10 text-[#111315]"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-lg">{loc.name}</h3>
                      {isPopular && loc.badge && (
                        <span className="text-xs font-medium px-2.5 py-1 rounded-[8px] bg-white/10 text-white whitespace-nowrap shrink-0">
                          {loc.badge}
                        </span>
                      )}
                    </div>
                    <p className={`text-xs ${isPopular ? "text-white/70" : "text-[#78808A]"}`}>
                      {loc.subtitle}
                    </p>

                    <div className="flex items-baseline gap-1.5 pt-1">
                      <span className="text-3xl font-semibold font-mono-num">
                        {formatPlanPrice(plan, lang)}
                      </span>
                      <span className={`text-xs ${isPopular ? "text-white/70" : "text-[#78808A]"}`}>
                        {plan.billing_type === "monthly" ? t.perMonth : t.oneTime}
                      </span>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-mono-num font-medium px-2.5 py-1.5 rounded-[8px] ${
                        isPopular
                          ? "bg-white/10 text-white"
                          : "bg-[#FAF9F6] border border-[#111315]/10 text-[#111315]"
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" strokeWidth={1.75} />
                      {plan.credits.toLocaleString()} {t.creditsUpload}
                    </div>

                    <ul className="space-y-2.5 pt-2 text-xs">
                      {loc.features.map((feat, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isPopular ? "text-white/80" : "text-[#15803D]"
                            }`}
                            strokeWidth={1.75}
                          />
                          <span className={isPopular ? "text-white/85" : "text-[#4B525A]"}>
                            {feat}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    onClick={onStartAuth}
                    className={`w-full min-h-[44px] rounded-[10px] font-medium text-sm transition-colors ${
                      isPopular
                        ? "bg-[#C93D1D] hover:bg-[#AD3216] text-white"
                        : "bg-[#111315] hover:bg-[#26292E] text-white"
                    }`}
                  >
                    {t.startWith15}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#111315] text-[#A1A6AD] py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-5">
            <span className="text-white font-medium">ShelfDrop AI</span>
            <a href="/guide" className="hover:text-white transition-colors">
              {sc.guideLink}
            </a>
            <a href="/about" className="hover:text-white transition-colors">
              About
            </a>
            <a href="/contact" className="hover:text-white transition-colors">
              Contact
            </a>
            <a href="/privacy" className="hover:text-white transition-colors">
              Privacy
            </a>
          </div>
          <a
            href="mailto:shelfdropai@gmail.com"
            className="flex items-center gap-1.5 text-[#A1A6AD] hover:text-white transition-colors"
            dir="ltr"
          >
            <Mail className="w-4 h-4" strokeWidth={1.75} />
            shelfdropai@gmail.com
          </a>
        </div>
      </footer>

      {showLiveDemo && (
        <LiveDemoModal onClose={() => setShowLiveDemo(false)} onStartAuth={onStartAuth} />
      )}
    </div>
  );
};
