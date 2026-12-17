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

interface Props {
  onClose: () => void;
  onOpenMyStore: () => void;
  onOpenApis: () => void;
}

const CHANNELS = [
  {
    name: "ShelfDrop Instant Shop (No Store Needed!)",
    region: "US • Thailand • Global",
    time: "Ready in 60 seconds",
    badge: "Easiest Start",
    steps: [
      "Open the 'My Store & Orders' tab to customize your permanent link (/s/your-brand).",
      "Add your Stripe Payment Link (US), Thai PromptPay ID, LINE ID, or WhatsApp number.",
      "Paste your shop link into your TikTok / Instagram bio and receive orders directly inside ShelfDrop AI.",
    ],
    links: [],
    action: "my_store",
  },
  {
    name: "TikTok Shop (US & Thailand)",
    region: "US & Thailand",
    time: "15–30 minutes",
    badge: "Highest Viral Sales",
    steps: [
      "Register a free Seller account on TikTok Shop US or TikTok Shop Thailand.",
      "Upload your ShelfDrop catalog via CSV or connect a Make.com / TikTok Webhook under 'API & Auto-Publish'.",
      "Copy the ready-made TikTok captions & hashtags generated automatically on every product card.",
    ],
    links: [
      { label: "TikTok Shop US Seller Center", url: "https://seller-us.tiktok.com/" },
      { label: "TikTok Shop Thailand Seller Center", url: "https://seller-th.tiktok.com/" },
    ],
  },
  {
    name: "Shopify (1-Click OAuth Auto-Upload)",
    region: "US & Global",
    time: "10 minutes",
    badge: "Best Full Store",
    steps: [
      "Start a Shopify store (starts at $1/mo trial).",
      "Open 'API & Auto-Publish' in ShelfDrop AI → enter mystore.myshopify.com → click 'Connect Shopify (1-Click OAuth)' or upload our Shopify CSV.",
      "Every shelf scan pushes titles, web packshots, prices & descriptions automatically.",
    ],
    links: [{ label: "Start Shopify Store", url: "https://www.shopify.com/free-trial" }],
    action: "apis",
  },
  {
    name: "eBay US & Amazon Seller Central",
    region: "United States",
    time: "10–20 minutes",
    badge: "US Marketplaces",
    steps: [
      "eBay (Fastest US Listing): Export 'eBay CSV' from ShelfDrop and upload in eBay Seller Hub → Reports → Uploads.",
      "Amazon Seller Central: Export 'Amazon CSV' (includes EAN/UPC barcode & 3 auto bullet points). Note: branded items on Amazon may require brand approval/ungating + Pro Seller plan ($39.99/mo).",
    ],
    links: [
      { label: "eBay Seller Hub (US)", url: "https://www.ebay.com/sh/ovw" },
      { label: "Amazon Seller Central (US)", url: "https://sell.amazon.com/" },
    ],
  },
  {
    name: "Shopee & Lazada (Thailand)",
    region: "Thailand",
    time: "10 minutes",
    badge: "Top in Thailand",
    steps: [
      "Open Shopee or Lazada Seller Center in Thailand.",
      "Click 'Shopee / Lazada CSV' in ShelfDrop AI (or Master Catalog) to download a mass-upload file with THB prices and packshot URLs.",
      "Upload directly in Seller Center → Mass Upload.",
    ],
    links: [
      { label: "Shopee TH Seller Center", url: "https://seller.shopee.co.th/" },
      { label: "Lazada TH Seller Center", url: "https://sellercenter.lazada.co.th/" },
    ],
  },
] as const;

export const StoreLaunchGuideModal: React.FC<Props> = ({
  onClose,
  onOpenMyStore,
  onOpenApis,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-white flex items-center justify-center">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">
                Launch Your Store — TikTok Shop, Shopify, eBay, Amazon & Shopee
              </h2>
              <p className="text-xs text-slate-500">
                No store yet? Follow any channel below to start selling your scanned products in minutes
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {CHANNELS.map((ch) => (
            <div
              key={ch.name}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                ch.badge === "Easiest Start"
                  ? "md:col-span-2 bg-indigo-50/60 border-indigo-200"
                  : "bg-white border-slate-200"
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                    {ch.badge === "Easiest Start" ? (
                      <Sparkles className="w-4 h-4 text-indigo-600" />
                    ) : (
                      <ShoppingBag className="w-4 h-4 text-slate-600" />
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

                <ul className="space-y-1.5 text-xs text-slate-600">
                  {ch.steps.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{st}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {"action" in ch && ch.action === "my_store" && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenMyStore();
                    }}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Store className="w-3.5 h-3.5" />
                    Open My Instant Shop Now
                  </button>
                )}
                {"action" in ch && ch.action === "apis" && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenApis();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    Connect Store API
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
