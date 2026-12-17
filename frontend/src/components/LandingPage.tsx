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
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Zap,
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
    subtitle: "One-time payment • Credits never expire",
    billing_type: "one_time",
    credits: 100,
    price_usd: 9.9,
    price_thb: 349,
    price_ils: 39,
    badge: "",
    features: [
      "100 product uploads to stores / CSV exports",
      "Unlimited free shelf scans — pay only when publishing",
      "Auto web packshots & bulk ±% pricing control",
      "Credits never expire",
    ],
  },
  {
    id: "credits_500",
    name: "Business Pack",
    subtitle: "Best value • Only $0.07 per product",
    billing_type: "one_time",
    credits: 500,
    price_usd: 34.9,
    price_thb: 1190,
    price_ils: 129,
    badge: "Most Popular",
    features: [
      "500 product uploads to Shopify, TikTok, Shopee, Lazada & Woo",
      "Direct 1-click API auto-publishing & batch sync",
      "Studio crops + official web catalog packshots",
      "Instant shareable social storefront (LINE & WhatsApp)",
    ],
  },
  {
    id: "pro_monthly",
    name: "Pro Monthly",
    subtitle: "For high-volume sellers & retail resellers",
    billing_type: "monthly",
    credits: 1500,
    price_usd: 29.9,
    price_thb: 990,
    price_ils: 119,
    badge: "High Volume",
    features: [
      "1,500 product uploads every month",
      "Instant auto-publish straight from mobile camera",
      "Priority Vision AI + web packshot enrichment",
      "Cancel anytime with 1 click",
    ],
  },
];

export const LandingPage: React.FC<Props> = ({ onStartAuth }) => {
  const { lang, t } = useI18n();
  const [plans, setPlans] = useState<PricingPlan[]>(FALLBACK_PLANS);

  useEffect(() => {
    api
      .getPublicPlans()
      .then((res) => {
        if (res.plans?.length) setPlans(res.plans);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Sticky Marketing Navbar */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center shadow-sm">
              <Camera className="w-5 h-5" />
            </div>
            <span className="font-black text-lg tracking-tight text-slate-900">
              ShelfDrop <span className="text-indigo-600">AI</span>
            </span>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-600">
            <a href="#how-it-works" className="hover:text-indigo-600 transition">
              {t.navHow}
            </a>
            <a href="#features" className="hover:text-indigo-600 transition">
              {t.navFeatures}
            </a>
            <a href="#pricing" className="hover:text-indigo-600 transition">
              {t.navPricing}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <div className="hidden sm:block">
              <InstallPwaButton variant="navbar" />
            </div>
            <button
              onClick={onStartAuth}
              className="hidden md:inline-flex px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
            >
              {t.navLogin}
            </button>
            <button
              onClick={onStartAuth}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm flex items-center gap-1.5 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t.navStartFree}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 text-white pt-16 pb-20 sm:pt-24 sm:pb-28">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(99,102,241,0.28),_transparent_55%)] pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center relative">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-indigo-200 backdrop-blur-sm">
              <Smartphone className="w-4 h-4 text-emerald-400" />
              {t.heroBadge}
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black leading-[1.12] tracking-tight">
              {t.heroTitle1}
              <br />
              <span className="bg-gradient-to-r from-indigo-300 via-fuchsia-300 to-emerald-300 bg-clip-text text-transparent">
                {t.heroTitle2}
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              {t.heroDesc}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={onStartAuth}
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-500 to-fuchsia-600 hover:opacity-95 text-white font-black text-sm sm:text-base shadow-xl shadow-indigo-950/50 flex items-center gap-2 transition"
              >
                <Camera className="w-5 h-5" />
                {t.heroCtaPrimary}
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </button>
              <InstallPwaButton variant="hero" />
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-slate-300">
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-400" />
                {t.heroBullet1}
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-400" />
                {t.heroBullet2}
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-400" />
                {t.heroBullet3}
              </span>
            </div>
          </div>

          {/* Real-Time Pipeline Preview Card */}
          <div className="lg:col-span-5">
            <div className="bg-slate-900/90 border border-white/15 rounded-3xl p-5 shadow-2xl space-y-4 backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-xs font-bold text-slate-200">{t.previewHeader}</span>
                </div>
                <span className="text-[11px] font-mono text-indigo-300">{t.previewSpeed}</span>
              </div>

              <div className="space-y-3">
                {[
                  {
                    step: "01",
                    title: t.step1Title,
                    desc: t.step1Desc,
                    color: "bg-indigo-500/20 text-indigo-300 border-indigo-400/30",
                  },
                  {
                    step: "02",
                    title: t.step2Title,
                    desc: t.step2Desc,
                    color: "bg-violet-500/20 text-violet-300 border-violet-400/30",
                  },
                  {
                    step: "03",
                    title: t.step3Title,
                    desc: t.step3Desc,
                    color: "bg-amber-500/20 text-amber-300 border-amber-400/30",
                  },
                  {
                    step: "04",
                    title: t.step4Title,
                    desc: t.step4Desc,
                    color: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30",
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="flex items-start gap-3 p-3 rounded-2xl bg-white/5 border border-white/10"
                  >
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center font-mono text-xs font-black shrink-0 ${item.color}`}
                    >
                      {item.step}
                    </div>
                    <div>
                      <div className="font-bold text-sm text-white">{item.title}</div>
                      <div className="text-xs text-slate-400 mt-0.5">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* US + Thailand Platforms Strip */}
      <section className="border-b border-slate-200 bg-slate-50 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-center gap-5 sm:gap-8 text-xs sm:text-sm font-extrabold text-slate-600">
          <span className="flex items-center gap-1.5 text-emerald-700">
            <ShoppingBag className="w-4 h-4" /> Shopify (US & Global)
          </span>
          <span className="flex items-center gap-1.5 text-orange-600">
            <Store className="w-4 h-4" /> Shopee & Lazada (TH)
          </span>
          <span className="flex items-center gap-1.5 text-slate-900">
            <Rocket className="w-4 h-4 text-indigo-600" /> TikTok Shop (US & TH)
          </span>
          <span className="flex items-center gap-1.5 text-violet-700">
            <Globe className="w-4 h-4" /> WooCommerce API
          </span>
          <span className="flex items-center gap-1.5 text-green-600">
            <Zap className="w-4 h-4" /> LINE & WhatsApp Storefront
          </span>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-20 max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
        <div id="how-it-works" className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-extrabold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full">
            {t.featuresBadge}
          </span>
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900">{t.featuresTitle}</h2>
          <p className="text-slate-600 text-sm sm:text-base">{t.featuresSub}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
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
                className="p-6 rounded-3xl border border-slate-200 bg-white hover:border-indigo-300 hover:shadow-md transition space-y-3"
              >
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-lg text-slate-900">{f.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pricing Section (Auto-switches USD $ / THB ฿ / ILS ₪ by language!) */}
      <section id="pricing" className="py-20 bg-slate-50 border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full">
              <Coins className="w-3.5 h-3.5" />
              {t.pricingBadge}
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900">{t.pricingTitle}</h2>
            <p className="text-slate-600 text-sm sm:text-base">{t.pricingSub}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {plans.map((plan) => {
              const isPopular = plan.id === "credits_500";
              const loc = getPlanLocalized(plan, lang);
              return (
                <div
                  key={plan.id}
                  className={`rounded-3xl p-6 flex flex-col justify-between gap-6 transition ${
                    isPopular
                      ? "bg-slate-900 text-white shadow-2xl ring-2 ring-indigo-500 scale-[1.01]"
                      : "bg-white border border-slate-200 text-slate-900 shadow-sm"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-black text-xl">{loc.name}</h3>
                      {loc.badge && (
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 ${
                            isPopular
                              ? "bg-indigo-500 text-white"
                              : "bg-indigo-50 text-indigo-700"
                          }`}
                        >
                          {loc.badge}
                        </span>
                      )}
                    </div>
                    <p className={`text-xs ${isPopular ? "text-slate-300" : "text-slate-500"}`}>
                      {loc.subtitle}
                    </p>

                    <div className="flex items-baseline gap-1.5 pt-1">
                      <span className="text-4xl font-black">{formatPlanPrice(plan, lang)}</span>
                      <span className={`text-xs ${isPopular ? "text-slate-300" : "text-slate-500"}`}>
                        {plan.billing_type === "monthly" ? t.perMonth : t.oneTime}
                      </span>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl ${
                        isPopular
                          ? "bg-white/10 text-emerald-300"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      {plan.credits.toLocaleString()} {t.creditsUpload}
                    </div>

                    <ul className="space-y-2.5 pt-2 text-xs">
                      {loc.features.map((feat, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isPopular ? "text-emerald-400" : "text-emerald-600"
                            }`}
                          />
                          <span className={isPopular ? "text-slate-200" : "text-slate-600"}>
                            {feat}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    onClick={onStartAuth}
                    className={`w-full py-3 rounded-2xl font-bold text-sm transition ${
                      isPopular
                        ? "bg-indigo-500 hover:bg-indigo-400 text-white shadow-lg"
                        : "bg-slate-900 hover:bg-slate-800 text-white"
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
      <footer className="bg-slate-950 text-slate-400 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-white font-bold">
            <Camera className="w-4 h-4 text-indigo-400" />
            <span>ShelfDrop AI — US & Thailand Retail-to-Online Platform</span>
          </div>
          <a
            href="mailto:shelfdropai@gmail.com"
            className="flex items-center gap-1.5 text-indigo-300 hover:text-white transition"
            dir="ltr"
          >
            <Mail className="w-4 h-4" />
            shelfdropai@gmail.com
          </a>
        </div>
      </footer>
    </div>
  );
};
