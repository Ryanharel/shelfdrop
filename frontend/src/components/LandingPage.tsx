import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  Coins,
  Globe,
  Layers,
  Mail,
  Percent,
  Rocket,
  ShieldCheck,
  Smartphone,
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

interface Props {
  onStartAuth: () => void;
}

const FALLBACK_PLANS: PricingPlan[] = [
  {
    id: "credits_100",
    name: "Starter Pack",
    subtitle: "One-time payment · Credits never expire",
    billing_type: "one_time",
    credits: 100,
    price_usd: 9.9,
    price_thb: 349,
    price_ils: 39,
    badge: "",
    features: [
      "100 product uploads to stores or CSV exports",
      "Unlimited shelf scans — pay only when publishing",
      "Official web photos and bulk ±% pricing control",
      "Credits never expire",
    ],
  },
  {
    id: "credits_500",
    name: "Business Pack",
    subtitle: "Best value · $0.07 per product",
    billing_type: "one_time",
    credits: 500,
    price_usd: 34.9,
    price_thb: 1190,
    price_ils: 129,
    badge: "Most Popular",
    features: [
      "500 product uploads to Shopify, Shopee, Lazada, eBay & Amazon",
      "Direct 1-click Shopify & WooCommerce API sync",
      "Google Lens visual match + multi-photo gallery",
      "Shareable DM catalog link for LINE & WhatsApp",
    ],
  },
  {
    id: "pro_monthly",
    name: "Pro Monthly",
    subtitle: "For high-volume sellers & sourcing teams",
    billing_type: "monthly",
    credits: 1500,
    price_usd: 29.9,
    price_thb: 990,
    price_ils: 119,
    badge: "High Volume",
    features: [
      "1,500 product uploads every month",
      "Parallel batch scanning from mobile camera",
      "Priority Google Lens + studio flat-lay cutouts",
      "Cancel anytime",
    ],
  },
];

const HERO_PREVIEW_COPY = {
  en: {
    skuTag: "SHF-014 · Google Lens verified",
    shelfSource: "Shelf tag detected",
    marginLabel: "Live margin",
    exportReady: "Ready for export",
    itemBrand: "Nivea Men",
    itemTitle: "Cool Kick Anti-Perspirant Spray 150ml",
    itemMeta: "5 official web photos · EN / TH / HE copy",
    marketComp: "Online avg $8.40",
  },
  th: {
    skuTag: "SHF-014 · ยืนยันภาพจาก Google Lens",
    shelfSource: "ราคาป้ายที่อ่านได้",
    marginLabel: "ปรับกำไรทันที",
    exportReady: "พร้อมส่งออกขึ้นร้าน",
    itemBrand: "Nivea Men",
    itemTitle: "สเปรย์ระงับกลิ่นกาย คูลคิก 150 มล.",
    itemMeta: "ภาพทางการ 5 มุม · คำอธิบายพร้อมลงขาย",
    marketComp: "ราคาตลาดออนไลน์ ฿289",
  },
  he: {
    skuTag: "SHF-014 · מאומת Google Lens",
    shelfSource: "מחיר מתווית המדף",
    marginLabel: "אחוז רווח חי",
    exportReady: "מוכן לייצוא לחנויות",
    itemBrand: "Nivea Men",
    itemTitle: "דאודורנט ספריי Cool Kick 150 מ״ל",
    itemMeta: "5 תמונות רשמיות מהרשת · תיאור מקצועי",
    marketComp: "ממוצע אונליין $8.40",
  },
} as const;

export const LandingPage: React.FC<Props> = ({ onStartAuth }) => {
  const { lang, t } = useI18n();
  const [plans, setPlans] = useState<PricingPlan[]>(FALLBACK_PLANS);
  const [demoMargin, setDemoMargin] = useState<number>(35);
  const hp = HERO_PREVIEW_COPY[lang];

  useEffect(() => {
    api
      .getPublicPlans()
      .then((res) => {
        if (res.plans?.length) setPlans(res.plans);
      })
      .catch(() => {});
  }, []);

  // Interactive signature price-tag calculation (฿169 shelf price -> live sell price)
  const shelfThb = 169;
  const sellDisplay =
    lang === "th"
      ? `฿${Math.round(shelfThb * (1 + demoMargin / 100))}`
      : `$${(shelfThb * 0.03 * (1 + demoMargin / 100)).toFixed(2)}`;

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111315]">
      {/* Quiet Studio Navbar */}
      <header className="sticky top-0 z-40 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-[#111315]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-[10px] bg-[#111315] text-white flex items-center justify-center">
              <Camera className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <span className="font-semibold text-base tracking-tight text-[#111315]">
              ShelfDrop <span className="text-[#78808A] font-medium">AI</span>
            </span>
          </div>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#4B525A]">
            <a href="#how-it-works" className="hover:text-[#111315] transition-colors">
              {t.navHow}
            </a>
            <a href="#features" className="hover:text-[#111315] transition-colors">
              {t.navFeatures}
            </a>
            <a href="#pricing" className="hover:text-[#111315] transition-colors">
              {t.navPricing}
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

      {/* Hero Section — Warm Studio Paper + Real Interactive Shelf-to-SKU Preview */}
      <section className="pt-12 pb-16 sm:pt-20 sm:pb-24 border-b border-[#111315]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Plain, direct offer in 3 seconds */}
          <div className="lg:col-span-6 space-y-6">
            <h1 className="text-4xl sm:text-5xl font-semibold leading-[1.1] tracking-tight text-[#111315]">
              {t.heroTitle1}{" "}
              <span className="text-[#C93D1D]">{t.heroTitle2}</span>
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
                <ArrowRight className="w-4 h-4 rtl:rotate-180" strokeWidth={1.75} />
              </button>
              <InstallPwaButton variant="hero" />
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs sm:text-sm text-[#4B525A]">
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

          {/* Right: Real Product Moment — Interactive Shelf-to-SKU Merchandising Card */}
          <div className="lg:col-span-6">
            <div className="bg-white rounded-[18px] border border-[#111315]/10 shadow-[0_1px_3px_rgba(17,19,21,0.04),0_12px_32px_rgba(17,19,21,0.06)] overflow-hidden">
              {/* Quiet Top Spec Bar */}
              <div className="px-5 py-3.5 bg-[#F3F2EE] border-b border-[#111315]/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[#111315]">
                  <span className="w-2 h-2 rounded-full bg-[#15803D]" />
                  <span className="font-mono-num">{hp.skuTag}</span>
                </div>
                <span className="text-xs font-mono-num text-[#78808A]">{hp.marketComp}</span>
              </div>

              {/* Merchandising Card Body */}
              <div className="p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row gap-5 items-start">
                  {/* Clean Studio Photo Sweep Mock */}
                  <div className="w-full sm:w-36 h-36 rounded-[12px] bg-[#FAF9F6] border border-[#111315]/10 flex flex-col items-center justify-center p-3 shrink-0">
                    <div className="w-12 h-20 rounded-md bg-[#111315] relative flex flex-col items-center justify-center shadow-sm">
                      <div className="w-5 h-2.5 bg-[#4B525A] rounded-t-sm absolute -top-2" />
                      <span className="text-[9px] font-mono-num text-white/90 tracking-tight">NIVEA</span>
                      <span className="text-[7px] text-white/60 mt-0.5">150ml</span>
                    </div>
                    <div className="flex items-center gap-1 mt-3">
                      <span className="w-4 h-4 rounded bg-white border border-[#111315]/30" />
                      <span className="w-4 h-4 rounded bg-white border border-[#111315]/10" />
                      <span className="w-4 h-4 rounded bg-white border border-[#111315]/10" />
                      <span className="w-4 h-4 rounded bg-white border border-[#111315]/10" />
                    </div>
                  </div>

                  {/* Extracted Listing Metadata */}
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="text-xs font-medium text-[#78808A]">{hp.itemBrand}</div>
                    <div className="text-lg font-semibold text-[#111315] leading-snug">
                      {hp.itemTitle}
                    </div>
                    <div className="text-xs text-[#4B525A]">{hp.itemMeta}</div>

                    {/* Signature Detail: Live Price-Tag Margin Strip */}
                    <div className="pt-2">
                      <div className="inline-flex flex-wrap items-center gap-2 px-3 py-2 rounded-[10px] bg-[#FAF9F6] border border-[#111315]/10 font-mono-num text-xs">
                        <span className="text-[#78808A]">{hp.shelfSource}:</span>
                        <span className="font-medium text-[#111315]">฿{shelfThb}</span>
                        <span className="text-[#78808A]">→</span>
                        <span className="font-semibold text-[#15803D]">+{demoMargin}%</span>
                        <span className="text-[#78808A]">→</span>
                        <span className="text-sm font-semibold text-[#111315]">{sellDisplay}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Interactive Live Margin Control */}
                <div className="pt-4 border-t border-[#111315]/10 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-medium text-[#4B525A]">{hp.marginLabel}</span>
                  <div className="flex items-center gap-1.5">
                    {[20, 35, 50].map((pct) => {
                      const active = demoMargin === pct;
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setDemoMargin(pct)}
                          className={`min-h-[34px] px-3 rounded-[8px] text-xs font-mono-num font-medium border transition-colors ${
                            active
                              ? "bg-[#111315] border-[#111315] text-white"
                              : "bg-white border-[#111315]/15 text-[#4B525A] hover:border-[#111315]/40"
                          }`}
                        >
                          +{pct}%
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ready Export Destinations */}
                <div className="pt-3 border-t border-[#111315]/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B525A]">
                  <span className="text-[#78808A]">{hp.exportReady}</span>
                  <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px] text-[#111315]">
                    <span className="px-2 py-1 rounded bg-[#F3F2EE]">Shopify</span>
                    <span className="px-2 py-1 rounded bg-[#F3F2EE]">Shopee</span>
                    <span className="px-2 py-1 rounded bg-[#F3F2EE]">Lazada</span>
                    <span className="px-2 py-1 rounded bg-[#F3F2EE]">eBay</span>
                    <span className="px-2 py-1 rounded bg-[#F3F2EE]">Amazon</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Marketplace Compatibility Strip */}
      <section className="border-b border-[#111315]/10 bg-[#F3F2EE] py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs sm:text-sm font-medium text-[#4B525A]">
          <span>Shopify (US & Global)</span>
          <span className="text-[#111315]/20">·</span>
          <span>Shopee & Lazada (TH)</span>
          <span className="text-[#111315]/20">·</span>
          <span>TikTok Shop</span>
          <span className="text-[#111315]/20">·</span>
          <span>eBay & Amazon CSV</span>
          <span className="text-[#111315]/20">·</span>
          <span>WooCommerce API</span>
        </div>
      </section>

      {/* Capabilities Grid — Clean Pure Sweep Cards */}
      <section id="features" className="py-16 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
        <div id="how-it-works" className="max-w-2xl space-y-2.5">
          <div className="text-xs font-medium text-[#C93D1D]">{t.featuresBadge}</div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#111315]">
            {t.featuresTitle}
          </h2>
          <p className="text-[#4B525A] text-sm sm:text-base leading-relaxed">{t.featuresSub}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            { icon: Smartphone, title: t.f1Title, desc: t.f1Desc },
            { icon: Layers, title: t.f2Title, desc: t.f2Desc },
            { icon: Globe, title: t.f3Title, desc: t.f3Desc },
            { icon: Percent, title: t.f4Title, desc: t.f4Desc },
            { icon: Rocket, title: t.f5Title, desc: t.f5Desc },
            { icon: ShieldCheck, title: t.f6Title, desc: t.f6Desc },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="p-6 rounded-[14px] border border-[#111315]/10 bg-white space-y-3"
              >
                <div className="w-10 h-10 rounded-[10px] bg-[#F3F2EE] text-[#111315] flex items-center justify-center">
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <h3 className="font-semibold text-base text-[#111315]">{f.title}</h3>
                <p className="text-sm text-[#4B525A] leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pricing Section — Pay Per Upload */}
      <section id="pricing" className="py-16 sm:py-24 bg-[#F3F2EE] border-t border-[#111315]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="max-w-2xl space-y-2.5">
            <div className="text-xs font-medium text-[#15803D]">{t.pricingBadge}</div>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#111315]">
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
                      {loc.badge && (
                        <span
                          className={`text-xs font-medium px-2.5 py-1 rounded-[8px] whitespace-nowrap shrink-0 ${
                            isPopular
                              ? "bg-white/10 text-white"
                              : "bg-[#F3F2EE] text-[#4B525A]"
                          }`}
                        >
                          {loc.badge}
                        </span>
                      )}
                    </div>
                    <p className={`text-xs ${isPopular ? "text-white/65" : "text-[#78808A]"}`}>
                      {loc.subtitle}
                    </p>

                    <div className="flex items-baseline gap-1.5 pt-1">
                      <span className="text-3xl font-semibold font-mono-num">
                        {formatPlanPrice(plan, lang)}
                      </span>
                      <span className={`text-xs ${isPopular ? "text-white/65" : "text-[#78808A]"}`}>
                        {plan.billing_type === "monthly" ? t.perMonth : t.oneTime}
                      </span>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-mono-num font-medium px-2.5 py-1.5 rounded-[8px] ${
                        isPopular
                          ? "bg-white/10 text-white/90"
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
                          <span className={isPopular ? "text-white/80" : "text-[#4B525A]"}>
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

      {/* Quiet Carbon Ink Footer */}
      <footer className="bg-[#111315] text-[#A1A6AD] py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-white font-medium">
            <Camera className="w-4 h-4 text-white/70" strokeWidth={1.75} />
            <span>ShelfDrop AI · US & Thailand Retail-to-Online Studio</span>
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
    </div>
  );
};
