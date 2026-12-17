import React, { createContext, useContext, useEffect, useState } from "react";
import type { PricingPlan } from "./types";

export type Lang = "en" | "th" | "he";

const STORAGE_KEY = "shelfdrop_lang";

export interface LangMeta {
  code: Lang;
  label: string;
  shortLabel: string;
  dir: "ltr" | "rtl";
  currencySymbol: string;
  currencyCode: "USD" | "THB" | "ILS";
}

export const LANG_META: Record<Lang, LangMeta> = {
  en: { code: "en", label: "English (US)", shortLabel: "EN", dir: "ltr", currencySymbol: "$", currencyCode: "USD" },
  th: { code: "th", label: "ไทย (TH)", shortLabel: "TH", dir: "ltr", currencySymbol: "฿", currencyCode: "THB" },
  he: { code: "he", label: "עברית", shortLabel: "HE", dir: "rtl", currencySymbol: "₪", currencyCode: "ILS" },
};

export function detectInitialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as Lang | null;
    if (saved && saved in LANG_META) return saved;
  } catch {
    // ignore
  }
  const nav = (navigator.language || "en").toLowerCase();
  if (nav.startsWith("th")) return "th";
  // Default US/Global English unless user explicitly switches to Thai or Hebrew
  return "en";
}

export function formatPlanPrice(plan: PricingPlan & { price_thb?: number }, lang: Lang): string {
  if (lang === "th") {
    const thb = plan.price_thb ?? Math.round(plan.price_usd * 34);
    return `฿${thb.toLocaleString()}`;
  }
  if (lang === "he") {
    return `₪${plan.price_ils}`;
  }
  return `$${Number.isInteger(plan.price_usd) ? plan.price_usd : plan.price_usd.toFixed(2)}`;
}

export function getPlanLocalized(plan: PricingPlan & Record<string, any>, lang: Lang) {
  return {
    name: plan[`name_${lang}`] || plan.name,
    subtitle: plan[`subtitle_${lang}`] || plan.subtitle,
    badge: plan[`badge_${lang}`] ?? plan.badge,
    features: (plan[`features_${lang}`] || plan.features) as string[],
  };
}

export const DICT = {
  en: {
    brandSub: "Shelf to Online Store • Private Workspace",
    navHow: "How It Works",
    navFeatures: "Features",
    navPricing: "Pricing & Credits",
    navLogin: "Sign In (Gmail)",
    navStartFree: "Start Free",
    installApp: "Install Phone App",
    installTitle: "Install ShelfDrop AI on Your Phone",
    installIosSteps:
      "On iPhone/Safari: tap the Share button at the bottom of Safari, then select 'Add to Home Screen'. On Android/Chrome: tap menu (⋮) → 'Install App'.",
    heroBadge: "Mobile Web App (PWA) • No App Store wait — snap & sell today",
    heroTitle1: "Snap a Shelf on Your Phone.",
    heroTitle2: "Sell Every Product Online in Seconds.",
    heroDesc:
      "ShelfDrop AI scans any store shelf photo, isolates every item with Vision AI + YOLO, reads shelf price tags, pulls clean catalog packshots from the web, lets you raise or lower all prices by %, and auto-publishes to Shopify, TikTok Shop, Shopee, Lazada & WooCommerce.",
    heroCtaPrimary: "Start Scanning Free (15 Credits)",
    heroCtaSecondary: "View Pricing (Pay Only on Upload)",
    heroBullet1: "Free unlimited shelf scans & editing",
    heroBullet2: "Private Gmail OTP account per seller",
    heroBullet3: "Direct rear-camera capture on iOS & Android",
    previewHeader: "Real-Time Automated Pipeline",
    previewSpeed: "~15 sec / shelf",
    step1Title: "Snap Shelf With Phone Camera",
    step1Desc: "Take one photo of an entire retail shelf with dozens of items & price tags",
    step2Title: "AI Detection, Crop & Deduplication",
    step2Desc: "YOLO-World + Gemini isolate every product and merge identical side-by-side facings",
    step3Title: "Web Catalog Photos + Bulk ±% Pricing",
    step3Desc: "Pull official packshots from the web & raise/lower all prices at once",
    step4Title: "1-Click Auto-Publish to Your Store",
    step4Desc: "Push directly to Shopify, TikTok Shop, Shopee, Lazada, WooCommerce or Social Store",
    featuresBadge: "Built for US & Thailand Resellers, Retailers & Social Sellers",
    featuresTitle: "Everything You Need to Turn Physical Shelves Into Online Sales",
    featuresSub:
      "Stop photographing items one by one and typing prices manually. Snap one shelf and launch a full online catalog.",
    f1Title: "Direct Phone Camera & PWA App",
    f1Desc:
      "Open on iPhone or Android, tap Snap Shelf to launch your rear camera immediately, and install directly to your home screen.",
    f2Title: "High-Density Shelf AI Detection",
    f2Desc:
      "Detects bottles, cans, tubes, jars & boxes row-by-row, crops clean studio cards, and merges duplicate facings automatically.",
    f3Title: "Professional Web Packshots & Specs",
    f3Desc:
      "4-layer catalog lookup (SerpAPI Google Shopping, Google CSE, Open Beauty Facts & DuckDuckGo) pulls official photos, barcodes & details.",
    f4Title: "Bulk ±% Price Control From Shelf Tag",
    f4Desc:
      "Reads prices straight from the shelf photo and lets you discount (-20%) or mark up (+50%) your entire catalog in one click.",
    f5Title: "Auto-Upload to Major Platforms",
    f5Desc:
      "Connect your own Shopify, WooCommerce, or TikTok / Shopee / Lazada Webhook API for 1-click publishing or ready-to-import CSVs.",
    f6Title: "Isolated Gmail OTP Accounts",
    f6Desc:
      "Every seller signs in securely with a 6-digit Gmail code and gets a completely private workspace for scans, pricing & API keys.",
    pricingBadge: "Fair Model: Scan for Free — Pay Only When Publishing",
    pricingTitle: "Credits & Pro Plans",
    pricingSub:
      "Every new account starts with 15 free credits. Spend 1 credit per published product — re-exports are always free.",
    perMonth: "/ month",
    oneTime: "one-time",
    creditsUpload: "product upload credits",
    startWith15: "Start With 15 Free Credits",
    // Login
    loginSub: "Shelf to Store • Isolated Private Seller Account",
    loginBadge: "Secure login via 6-digit verification code to Gmail (@gmail.com) only",
    loginTitle: "Sign In to Your Seller Account",
    loginDesc:
      "Enter your Google Mail address to receive a 6-digit login code. All your scans, products, and store API keys stay strictly private.",
    loginEmailLabel: "Google Email Address (Gmail only)",
    loginSendBtn: "Send 6-Digit Code to Gmail",
    loginOtpTitle: "Enter Verification Code",
    loginOtpSentTo: "We sent a 6-digit code to",
    loginDevLabel: "Verification code (local dev mode):",
    loginFillCode: "Auto-Fill",
    loginCodeLabel: "6-Digit Code",
    loginVerifyBtn: "Verify & Enter Workspace",
    loginChangeEmail: "Change Gmail address",
    loginResend: "Send new code",
    loginBackLanding: "← Back to ShelfDrop AI Home",
    loginGmailOnlyErr: "Please sign in with a Google Mail address (@gmail.com) only.",
    // Workspace
    tabStudio: "Scan Studio & Catalog",
    tabStore: "Social Store",
    btnCamera: "Snap Shelf",
    btnUpload: "Upload Photo",
    btnCredits: "Credits",
    btnApis: "API & Auto-Publish",
    btnLogout: "Sign Out",
    dropTitle: "Snap a Shelf on Your Phone or Upload Photo",
    dropSub: "Free scanning • Pay credits only when uploading to your store",
    btnOpenCam: "Open Camera",
    btnPickFile: "Choose File",
    samplesTitle: "Try a 1-Click Sample Shelf Scan:",
    myScans: "My Scans",
    noScansYet: "Your workspace is ready — snap a shelf with your camera or try a sample.",
    productsUnit: "products",
    // Bulk pricing
    pricingPanelTitle: "Bulk Price Control From Shelf Photo (Discount or Markup %)",
    pricingExact: "Exact shelf price from photo (0%)",
    pricingHigher: (p: number) => `All products are +${p}% more expensive than the shelf photo`,
    pricingLower: (p: number) => `All products are ${Math.abs(p)}% cheaper than the shelf photo`,
    changePct: "Adjust (%):",
    rateLabel: "Rate",
    sameCurrencyBtn: "1:1 Same Currency",
    roundWhole: "Round Whole",
    round90: ".90 Ending",
    roundExact: "Exact",
    applyAllBtn: (n: number) => `Apply to All ${n} Products`,
    // Publish / export
    unlockedMsg: "This scan is unlocked for unlimited uploads & exports (0 extra credits)",
    costLine: (n: number) => `First upload/export cost: ${n} credits (1 credit per active item — toggle off items you don't need)`,
    autoPublishLabel: "Auto-Publish (API):",
    btnEnrichAll: "Fetch Web Photos & Details",
    btnOpenStore: "Shareable Store",
    searchPlaceholder: "Search product, brand, or shelf text...",
    allRows: "All Rows",
    rowLabel: "Row",
    allCats: "All Categories",
    // Billing modal
    walletTitle: "Credits Wallet & Upload Packs",
    walletSub: "Scan for free — spend 1 credit only when publishing or exporting a product",
    sandboxNotice: "Sandbox Mode: Click any pack to top up instantly for testing. Connect live Lemon Squeezy / Stripe links in backend/.env for real payments.",
    btnBuyLive: "Continue to Secure Checkout",
    btnBuySandbox: "Top Up Credits Now",
    ledgerTitle: "Recent Credit Activity",
    // Storefront
    orderWhatsapp: "Order on WhatsApp",
    orderLine: "Order on LINE",
    addToCart: "Add to Cart",
    socialPostTitle: "Ready TikTok / Instagram Caption",
    copyBtn: "Copy",
    copiedBtn: "Copied!",
    shareStoreBtn: "Share Store Link",
    backToEdit: "Back to Studio",
    // Google Sign-In + Shelf Overlay + Product Cards + Profiles
    continueWithGoogle: "Continue with Google",
    orWithEmailCode: "or sign in with a Gmail code",
    googleSetupHint:
      "To enable 1-click Google Sign-In, paste GOOGLE_CLIENT_ID in backend/.env (from Google Cloud Console → OAuth Client ID). Meanwhile, you can sign in instantly with your Gmail code below.",
    unidentifiedTooltip: "Unable to identify this product online (blurry or unrecognized)",
    shelfMapLabel: "Shelf Detection Map",
    unidentifiedLabel: "unidentified",
    toggleDuplicates: "Duplicates",
    toggleBoxes: "Boxes",
    toggleOriginal: "Original",
    shelfMapFooter: "Click any identified product to edit its profile • Hover dashed (?) items to see why they were excluded",
    studioImg: "Studio",
    shelfImg: "Shelf",
    webImg: "Web",
    shelfPriceLbl: "Shelf Price",
    sellPriceLbl: "Sell Price",
    searchWebBtn: "Search Web",
    enrichedBtn: "Web Enriched",
    noBrandLbl: "Generic",
    highlightsTitle: "Key Product Highlights",
    howToUseTitle: "How to Use",
    specsTitle: "Specifications",
    productProfileTitle: "Professional Product Profile",
    welcomeTitle: (name: string, credits: number) => `Welcome, ${name}! You have ${credits} free credits`,
    welcomeDesc:
      "Your private workspace is clean and ready. Snap a retail shelf photo with your phone camera or upload an image — AI will detect only clear, identifiable products, build a full e-commerce profile for each one, and pull official web photos.",
  },
  th: {
    brandSub: "ถ่ายชั้นวางเป็นร้านออนไลน์ • พื้นที่ส่วนตัวแยกบัญชี",
    navHow: "วิธีใช้งาน",
    navFeatures: "ฟีเจอร์เด่น",
    navPricing: "ราคาและเครดิต",
    navLogin: "เข้าสู่ระบบ (Gmail)",
    navStartFree: "เริ่มใช้งานฟรี",
    installApp: "ติดตั้งแอปบนมือถือ",
    installTitle: "ติดตั้ง ShelfDrop AI ลงหน้าจอมือถือ",
    installIosSteps:
      "สำหรับ iPhone (Safari): กดปุ่มแชร์ด้านล่าง แล้วเลือก 'เพิ่มไปยังหน้าจอโฮม' (Add to Home Screen) • สำหรับ Android (Chrome): กดเมนู (⋮) → 'ติดตั้งแอป'",
    heroBadge: "เว็บแอปมือถือ (PWA) • ไม่ต้องรอ App Store — ถ่ายแล้วขายได้ทันที",
    heroTitle1: "ถ่ายรูปชั้นวางจากมือถือ",
    heroTitle2: "เปลี่ยนเป็นสินค้าพร้อมขายในไม่กี่วินาที",
    heroDesc:
      "ShelfDrop AI สแกนรูปชั้นวางสินค้าทั้งชั้น แยกและครอปสินค้าแต่ละชิ้นด้วย Vision AI + YOLO อ่านป้ายราคา ดึงภาพแคตตาล็อกสวยๆ จากเว็บ ปรับราคาเพิ่มหรือลดเป็น % ทั้งหมดพร้อมกัน และอัปโหลดอัตโนมัติไปยัง Shopee, Lazada, TikTok Shop, Shopify และ WooCommerce",
    heroCtaPrimary: "เริ่มสแกนฟรี (รับ 15 เครดิตฟรี)",
    heroCtaSecondary: "ดูราคา (จ่ายเฉพาะตอนอัปโหลด)",
    heroBullet1: "สแกนและแก้ไขสินค้าได้ฟรีไม่จำกัด",
    heroBullet2: "บัญชีส่วนตัวแยกอิสระด้วยรหัส OTP ผ่าน Gmail",
    heroBullet3: "เปิดกล้องหลังมือถือถ่ายได้ทันทีทั้ง iOS และ Android",
    previewHeader: "ระบบอัตโนมัติแบบเรียลไทม์",
    previewSpeed: "~15 วินาที / ชั้นวาง",
    step1Title: "ถ่ายรูปชั้นวางด้วยกล้องมือถือ",
    step1Desc: "ถ่ายเพียง 1 รูป ครอบคลุมสินค้าหลายสิบชิ้นพร้อมป้ายราคาบนชั้น",
    step2Title: "AI ตรวจจับ ครอป และรวมสินค้าซ้ำ",
    step2Desc: "YOLO-World + Gemini แยกสินค้าทีละชิ้นและรวมสินค้าชนิดเดียวกันอัตโนมัติ",
    step3Title: "ดึงภาพแคตตาล็อกจากเว็บ + ปรับราคา ±%",
    step3Desc: "ดึงภาพสินค้าพื้นขาวมืออาชีพ พร้อมปรับราคาขึ้นหรือลงทั้งชั้นในคลิกเดียว",
    step4Title: "อัปโหลดเข้าร้านค้าอัตโนมัติ",
    step4Desc: "ส่งตรงไป Shopee, Lazada, TikTok Shop, Shopify, WooCommerce หรือแชร์ผ่าน LINE",
    featuresBadge: "ออกแบบเพื่อพ่อค้าแม่ค้าออนไลน์และร้านค้าปลีกในไทยและอเมริกา",
    featuresTitle: "ครบทุกเครื่องมือ เปลี่ยนสินค้าหน้าร้านเป็นยอดขายออนไลน์",
    featuresSub:
      "ไม่ต้องเสียเวลาถ่ายรูปทีละชิ้น ค้นหาข้อมูล หรือพิมพ์ราคาเอง แค่ถ่ายชั้นวางเดียวได้ครบทั้งแคตตาล็อก",
    f1Title: "ถ่ายจากกล้องมือถือทันที (PWA)",
    f1Desc:
      "เปิดผ่านเบราว์เซอร์บน iPhone หรือ Android กดถ่ายชั้นวางได้ทันที และเพิ่มไอคอนลงหน้าจอโฮมเหมือนแอปจริง",
    f2Title: "AI แยกสินค้าบนชั้นวางหนาแน่น",
    f2Desc:
      "ตรวจจับขวด สเปรย์ ซองครีม และกล่องสินค้าทีละแถว พร้อมครอปภาพสตูดิโอและรวมสินค้าที่วางเรียงซ้ำกัน",
    f3Title: "ดึงภาพสินค้าและรายละเอียดจากเว็บ",
    f3Desc:
      "ระบบค้นหา 4 ชั้น (SerpAPI Google Shopping, Google, Open Beauty Facts, DuckDuckGo) ดึงภาพทางการ บาร์โค้ด และขนาด",
    f4Title: "ปรับราคา ±% จากป้ายราคาในรูปทั้งหมดพร้อมกัน",
    f4Desc:
      "อ่านราคาจากป้ายบนชั้นวางแล้วสั่งลดราคา (-20%) หรือบวกกำไร (+50%) ให้สินค้าทุกชิ้นพร้อมกันทันที",
    f5Title: "อัปโหลดอัตโนมัติไปแพลตฟอร์มดัง",
    f5Desc:
      "เชื่อม API ของคุณเองสำหรับ Shopify, WooCommerce, TikTok / Webhook หรือดาวน์โหลดไฟล์ CSV สำหรับ Shopee & Lazada",
    f6Title: "บัญชีส่วนตัวปลอดภัยด้วย Gmail OTP",
    f6Desc:
      "เข้าสู่ระบบด้วยรหัส 6 หลักผ่าน Gmail ข้อมูลการสแกน ราคา และคีย์ API ของแต่ละร้านแยกเป็นส่วนตัว 100%",
    pricingBadge: "แฟร์ที่สุด: สแกนฟรี — จ่ายเฉพาะตอนอัปโหลดขึ้นร้าน",
    pricingTitle: "แพ็กเกจเครดิตและรายเดือน",
    pricingSub:
      "ทุกบัญชีใหม่รับ 15 เครดิตฟรีทันที ใช้เพียง 1 เครดิตต่อสินค้า 1 ชิ้นที่อัปโหลด — ส่งออกซ้ำฟรีตลอด",
    perMonth: "/ เดือน",
    oneTime: "จ่ายครั้งเดียว",
    creditsUpload: "เครดิตสำหรับอัปโหลดสินค้า",
    startWith15: "เริ่มต้นรับ 15 เครดิตฟรี",
    // Login
    loginSub: "เปลี่ยนชั้นวางเป็นร้านออนไลน์ • บัญชีส่วนตัวแยกแต่ละร้าน",
    loginBadge: "เข้าสู่ระบบปลอดภัยด้วยรหัส 6 หลักผ่าน Gmail (@gmail.com) เท่านั้น",
    loginTitle: "เข้าสู่ระบบบัญชีร้านค้าของคุณ",
    loginDesc:
      "กรอกอีเมล Gmail เพื่อรับรหัส OTP 6 หลัก ข้อมูลสินค้า การสแกน และ API Key ของคุณจะถูกเก็บแยกเป็นส่วนตัว",
    loginEmailLabel: "อีเมล Google (เฉพาะ @gmail.com)",
    loginSendBtn: "ส่งรหัสยืนยันไปยัง Gmail",
    loginOtpTitle: "กรอกรหัสยืนยัน 6 หลัก",
    loginOtpSentTo: "เราส่งรหัส 6 หลักไปยัง",
    loginDevLabel: "รหัสยืนยัน (โหมดทดสอบในเครื่อง):",
    loginFillCode: "กรอกอัตโนมัติ",
    loginCodeLabel: "รหัส 6 หลัก",
    loginVerifyBtn: "ยืนยันรหัสและเข้าใช้งาน",
    loginChangeEmail: "เปลี่ยนอีเมล Gmail",
    loginResend: "ส่งรหัสใหม่",
    loginBackLanding: "← กลับสู่หน้าแรก ShelfDrop AI",
    loginGmailOnlyErr: "กรุณาใช้อีเมล Google (@gmail.com) เท่านั้น",
    // Workspace
    tabStudio: "สตูดิโอสแกนและแคตตาล็อก",
    tabStore: "หน้าร้านโซเชียล",
    btnCamera: "ถ่ายชั้นวาง",
    btnUpload: "อัปโหลดรูป",
    btnCredits: "เครดิต",
    btnApis: "เชื่อมต่อ API",
    btnLogout: "ออกจากระบบ",
    dropTitle: "ถ่ายรูปชั้นวางจากมือถือ หรืออัปโหลดรูป",
    dropSub: "สแกนฟรี • หักเครดิตเฉพาะตอนอัปโหลดขึ้นร้านค้า",
    btnOpenCam: "เปิดกล้องถ่าย",
    btnPickFile: "เลือกไฟล์รูป",
    samplesTitle: "ทดลองสแกนรูปชั้นวางตัวอย่างใน 1 คลิก:",
    myScans: "ประวัติการสแกนของฉัน",
    noScansYet: "บัญชีของคุณพร้อมแล้ว — กดเปิดกล้องถ่ายชั้นวาง หรือทดลองจากรูปตัวอย่างได้เลย",
    productsUnit: "สินค้า",
    // Bulk pricing
    pricingPanelTitle: "ปรับราคาสินค้าทั้งหมดจากป้ายราคาในรูป (ลดราคา หรือ บวกกำไร %)",
    pricingExact: "ราคาเท่ากับป้ายบนชั้นวางในรูป (0%)",
    pricingHigher: (p: number) => `ปรับราคาสินค้าทั้งหมดแพงขึ้น +${p}% จากป้ายในรูป`,
    pricingLower: (p: number) => `ปรับราคาสินค้าทั้งหมดถูกลง ${Math.abs(p)}% จากป้ายในรูป`,
    changePct: "ปรับ (%):",
    rateLabel: "อัตราแลกเปลี่ยน",
    sameCurrencyBtn: "1:1 ใช้สกุลเงินเดียวกับรูป",
    roundWhole: "ปัดเศษจำนวนเต็ม",
    round90: "ลงท้าย .90",
    roundExact: "ราคาตรงเป๊ะ",
    applyAllBtn: (n: number) => `ใช้กับสินค้าทั้ง ${n} รายการ`,
    // Publish / export
    unlockedMsg: "ปลดล็อกการส่งออกแล้ว — อัปโหลดหรือดาวน์โหลดซ้ำได้ฟรี (0 เครดิต)",
    costLine: (n: number) => `ค่าอัปโหลด/ส่งออกครั้งแรก: ${n} เครดิต (1 เครดิต/สินค้าที่เปิดขาย — ปิดรายการที่ไม่ต้องการก่อนได้)`,
    autoPublishLabel: "อัปโหลดอัตโนมัติ (API):",
    btnEnrichAll: "ดึงภาพและข้อมูลจากเว็บ",
    btnOpenStore: "เปิดหน้าร้านแชร์",
    searchPlaceholder: "ค้นหาชื่อสินค้า แบรนด์ หรือข้อความบนฉลาก...",
    allRows: "ทุกชั้นวาง",
    rowLabel: "ชั้นที่",
    allCats: "ทุกหมวดหมู่",
    // Billing modal
    walletTitle: "กระเป๋าเครดิตและแพ็กเกจ",
    walletSub: "สแกนฟรี — ใช้เพียง 1 เครดิตเฉพาะตอนอัปโหลดขึ้นร้านหรือส่งออก CSV",
    sandboxNotice: "โหมดทดสอบ (Sandbox): กดเติมเครดิตเพื่อทดสอบได้ทันที หากต้องการรับชำระเงินจริงให้ใส่ลิงก์ Lemon Squeezy ใน backend/.env",
    btnBuyLive: "ไปยังหน้าชำระเงินปลอดภัย",
    btnBuySandbox: "เติมเครดิตทันที",
    ledgerTitle: "ประวัติการใช้เครดิตล่าสุด",
    // Storefront
    orderWhatsapp: "สั่งซื้อทาง WhatsApp",
    orderLine: "สั่งซื้อทาง LINE",
    addToCart: "เพิ่มลงตะกร้า",
    socialPostTitle: "แคปชันพร้อมโพสต์ TikTok / IG / Facebook",
    copyBtn: "คัดลอก",
    copiedBtn: "คัดลอกแล้ว!",
    shareStoreBtn: "แชร์ลิงก์ร้านค้า",
    backToEdit: "กลับไปแก้ไข",
    continueWithGoogle: "ดำเนินการต่อด้วย Google",
    orWithEmailCode: "หรือเข้าสู่ระบบด้วยรหัสผ่าน Gmail",
    googleSetupHint:
      "หากต้องการเปิดปุ่มเข้าสู่ระบบด้วย Google ในคลิกเดียว ให้เพิ่ม GOOGLE_CLIENT_ID ใน backend/.env ตอนนี้สามารถเข้าสู่ระบบด้วยรหัส 6 หลักผ่าน Gmail ด้านล่างได้ทันที",
    unidentifiedTooltip: "ไม่สามารถระบุสินค้านี้บนเว็บได้ (ภาพไม่ชัดหรือไม่พบข้อมูล)",
    shelfMapLabel: "แผนที่ตรวจจับสินค้าบนชั้นวาง",
    unidentifiedLabel: "ระบุไม่ได้",
    toggleDuplicates: "สินค้าซ้ำ",
    toggleBoxes: "กรอบสินค้า",
    toggleOriginal: "ภาพต้นฉบับ",
    shelfMapFooter: "คลิกสินค้าที่ตรวจพบเพื่อแก้ไขโปรไฟล์ • วางเมาส์บนกรอบประ (?) เพื่อดูสินค้าที่ถูกคัดออก",
    studioImg: "สตูดิโอ",
    shelfImg: "จากชั้น",
    webImg: "จากเว็บ",
    shelfPriceLbl: "ราคาบนชั้น",
    sellPriceLbl: "ราคาขาย",
    searchWebBtn: "ค้นหาเว็บ",
    enrichedBtn: "ดึงข้อมูลแล้ว",
    noBrandLbl: "ทั่วไป",
    highlightsTitle: "จุดเด่นของสินค้า",
    howToUseTitle: "วิธีใช้",
    specsTitle: "ข้อมูลจำเพาะ",
    productProfileTitle: "โปรไฟล์สินค้ามืออาชีพ",
    welcomeTitle: (name: string, credits: number) => `ยินดีต้อนรับ ${name}! คุณมี ${credits} เครดิตฟรี`,
    welcomeDesc:
      "พื้นที่ร้านค้าส่วนตัวของคุณพร้อมใช้งานแล้ว ถ่ายรูปชั้นวางสินค้าจากกล้องมือถือหรืออัปโหลดรูป — ระบบ AI จะคัดเฉพาะสินค้าที่ชัดเจน สร้างโปรไฟล์สินค้าพร้อมคำอธิบาย และดึงภาพทางการจากเว็บให้อัตโนมัติ",
  },
  he: {
    brandSub: "ממדף לחנות אונליין • אזור אישי מבודד",
    navHow: "איך זה עובד",
    navFeatures: "יכולות מרכזיות",
    navPricing: "מחירים וקרדיטים",
    navLogin: "התחברות (Gmail)",
    navStartFree: "התחל בחינם",
    installApp: "התקן אפליקציה בטלפון",
    installTitle: "התקנת ShelfDrop AI על מסך הבית בטלפון",
    installIosSteps:
      "באייפון (Safari): לחצו על כפתור השיתוף בתחתית המסך ובחרו 'הוסף למסך הבית'. באנדרואיד (Chrome): לחצו על התפריט (⋮) ← 'התקן אפליקציה'.",
    heroBadge: "אפליקציית Web & מובייל (PWA) • בלי לחכות ל-App Store — צלם ומכור היום",
    heroTitle1: "צלם מדף בטלפון.",
    heroTitle2: "תוך שניות — כל המוצרים בחנות שלך.",
    heroDesc:
      "ShelfDrop AI סורקת צילום של מדף שלם, מפרידה וחותכת כל מוצר בנפרד באמצעות Vision AI + YOLO, קוראת את המחיר מהתווית, שולפת תמונות קטלוג מקצועיות מהרשת, מאפשרת להוזיל או לייקר את כל המחירים באחוזים ומעלה אוטומטית ל-Shopify, TikTok Shop, Shopee, Lazada ו-WooCommerce.",
    heroCtaPrimary: "התחל לסרוק בחינם (15 קרדיטים מתנה)",
    heroCtaSecondary: "ראה מחירים (תשלום רק בהעלאה)",
    heroBullet1: "סריקה ועריכה בחינם לגמרי",
    heroBullet2: "חשבון אישי מבודד ב-Gmail OTP",
    heroBullet3: "צילום ישיר מהמצלמה האחורית באייפון ואנדרואיד",
    previewHeader: "תהליך אוטומטי בזמן אמת",
    previewSpeed: "~15 שניות למדף",
    step1Title: "צילום מדף מהמצלמה בטלפון",
    step1Desc: "מצלמים מדף עם עשרות מוצרים ותוויות מחיר בתמונה אחת",
    step2Title: "זיהוי, חיתוך ואיחוד כפילויות AI",
    step2Desc: "YOLO-World + Gemini מפרידים כל מוצר ומאחדים עותקים זהים",
    step3Title: "תמונות קטלוג מהרשת + תמחור גורף (±%)",
    step3Desc: "תמונות Packshot רשמיות מהרשת + העלאה או הוזלה באחוזים",
    step4Title: "העלאה אוטומטית לחנות שלך",
    step4Desc: "דחיפה ישירה ל-Shopify, TikTok Shop, Shopee, Lazada, WooCommerce או חנות שיתוף",
    featuresBadge: "מותאם לשוק האמריקאי, התאילנדי והישראלי",
    featuresTitle: "כל מה שצריך כדי להפוך מלאי פיזי למכירות אונליין",
    featuresSub:
      "במקום לצלם מוצר-מוצר ולהקליד מחירים שעות — מצלמים מדף אחד ומקבלים קטלוג שלם.",
    f1Title: "צילום ישיר מהטלפון (PWA)",
    f1Desc:
      "פותחים מהדפדפן באייפון או באנדרואיד, מצלמים מדף בלחיצה ומתקינים על מסך הבית בלי לחכות לאישור חנויות האפליקציות.",
    f2Title: "זיהוי וחיתוך מדויק של עשרות מוצרים",
    f2Desc:
      "מפריד בקבוקים, קופסאות ושקיות לפי שורות מדף, חותך תמונות סטודיו ומאחד אוטומטית כפילויות.",
    f3Title: "תמונות קטלוג מקצועיות מהרשת",
    f3Desc:
      "מפל חיפוש בן 4 שכבות (SerpAPI, Google, Open Beauty Facts, DuckDuckGo) ששולף תמונות Packshot נקיות וברקודים.",
    f4Title: "שינוי מחיר גורף באחוזים (±%)",
    f4Desc:
      "המחירים נקראים מהתווית בתמונה — ותוכל להוזיל (-20%) או לייקר (+50%) את כל הקטלוג בבת אחת.",
    f5Title: "העלאה אוטומטית לכל פלטפורמה",
    f5Desc:
      "חיבור API ישיר ל-Shopify, WooCommerce ו-TikTok/Webhook + קובצי CSV מוכנים ל-Shopee ו-Lazada.",
    f6Title: "אזור אישי מבודד ב-Gmail OTP",
    f6Desc:
      "כניסה מאובטחת באמצעות קוד ל-Gmail בלבד. כל הסריקות, החנויות ומפתחות ה-API של כל לקוח מופרדים לחלוטין.",
    pricingBadge: "מודל הוגן: סורקים בחינם — משלמים רק בזמן העלאה לפלטפורמה",
    pricingTitle: "חבילות קרדיטים ומנויים",
    pricingSub:
      "כל חשבון חדש מקבל 15 קרדיטים חינם. משלמים קרדיט אחד לכל מוצר שמעלים — ייצוא חוזר חינם.",
    perMonth: "/ לחודש",
    oneTime: "חד-פעמי",
    creditsUpload: "קרדיטים להעלאת מוצרים",
    startWith15: "התחל עם 15 קרדיטים חינם",
    // Login
    loginSub: "ממדף לחנות אונליין • חשבון אישי מבודד לכל לקוח",
    loginBadge: "כניסה מאובטחת באמצעות קוד אימות ל-Gmail בלבד (@gmail.com)",
    loginTitle: "כניסה לחשבון האישי",
    loginDesc:
      "הזן את כתובת ה-Gmail שלך ונשלח אליך קוד חד-פעמי בן 6 ספרות. כל הסריקות ומפתחות ה-API שלך נשמרים בנפרד.",
    loginEmailLabel: "כתובת מייל Google (Gmail בלבד)",
    loginSendBtn: "שלח קוד אימות ל-Gmail",
    loginOtpTitle: "הזן את קוד האימות",
    loginOtpSentTo: "שלחנו קוד בן 6 ספרות אל",
    loginDevLabel: "קוד אימות (מצב פיתוח מקומי):",
    loginFillCode: "מלא קוד",
    loginCodeLabel: "קוד בן 6 ספרות",
    loginVerifyBtn: "אמת קוד והיכנס לחשבון",
    loginChangeEmail: "החלף כתובת Gmail",
    loginResend: "שלח קוד חדש",
    loginBackLanding: "← חזרה לדף הבית של ShelfDrop AI",
    loginGmailOnlyErr: "ניתן להתחבר באמצעות כתובת מייל של Google בלבד (@gmail.com).",
    // Workspace
    tabStudio: "סטודיו סריקה וקטלוג",
    tabStore: "חנות לשיתוף",
    btnCamera: "צלם מדף",
    btnUpload: "העלה תמונה",
    btnCredits: "קרדיטים",
    btnApis: "חיבורי API",
    btnLogout: "התנתק",
    dropTitle: "צלם מדף בטלפון או העלה תמונה",
    dropSub: "סריקה בחינם • משלמים קרדיטים רק בזמן ההעלאה לחנות",
    btnOpenCam: "פתח מצלמה",
    btnPickFile: "בחר קובץ",
    samplesTitle: "סרוק תמונת מדף לדוגמה לחשבון שלך:",
    myScans: "הסריקות שלי",
    noScansYet: "האזור האישי שלך נקי — צלם מדף מהטלפון או בחר דוגמה כדי להתחיל.",
    productsUnit: "מוצרים",
    // Bulk pricing
    pricingPanelTitle: "קביעת מחיר גורפת לכל המוצרים לפי המחיר בתמונה (הוזלה או ייקור ב-%)",
    pricingExact: "מחיר זהה למחיר המדף בתמונה (0%)",
    pricingHigher: (p: number) => `כל המוצרים יקרים יותר ב-${p}% מהמחיר שמוצג בתמונה`,
    pricingLower: (p: number) => `כל המוצרים זולים יותר ב-${Math.abs(p)}% מהמחיר שמוצג בתמונה`,
    changePct: "שינוי (%):",
    rateLabel: "שער",
    sameCurrencyBtn: "1:1 כמו בתמונה",
    roundWhole: "עיגול שלם",
    round90: "סיומת .90",
    roundExact: "מדויק",
    applyAllBtn: (n: number) => `החל על כל ${n} המוצרים`,
    // Publish / export
    unlockedMsg: "סריקה זו פתוחה להעלאה וייצוא ללא הגבלה (שולם כבר — 0 קרדיטים)",
    costLine: (n: number) => `עלות העלאה/ייצוא ראשונה: ${n} קרדיטים (קרדיט 1 לכל מוצר פעיל • הסתר מוצרים מיותרים)`,
    autoPublishLabel: "העלאה אוטומטית (API):",
    btnEnrichAll: "שלוף תמונות ופרטים מהרשת",
    btnOpenStore: "חנות לשיתוף",
    searchPlaceholder: "חפש מוצר, מותג או טקסט מהמדף...",
    allRows: "כל השורות",
    rowLabel: "שורה",
    allCats: "הכל",
    // Billing modal
    walletTitle: "ארנק קרדיטים וחבילות העלאה",
    walletSub: "סורקים בחינם — משלמים קרדיט 1 בלבד לכל מוצר שמועלה לחנות או מיוצא",
    sandboxNotice: "מצב בדיקה מקומי (Sandbox): ניתן לטעון קרדיטים בלחיצה לבדיקה. לסליקה חיה הגדר קישורי Lemon Squeezy ב-backend/.env.",
    btnBuyLive: "המשך לתשלום מאובטח",
    btnBuySandbox: "טען קרדיטים עכשיו",
    ledgerTitle: "היסטוריית קרדיטים אחרונה",
    // Storefront
    orderWhatsapp: "הזמן בוואטסאפ",
    orderLine: "הזמן ב-LINE",
    addToCart: "הוסף לסל",
    socialPostTitle: "פוסט מוכן לטיקטוק / אינסטגרם",
    copyBtn: "העתק",
    copiedBtn: "הועתק!",
    shareStoreBtn: "שתף קישור לחנות",
    backToEdit: "חזרה לעריכה",
    continueWithGoogle: "המשך עם חשבון Google",
    orWithEmailCode: "או התחבר עם קוד אימות ל-Gmail",
    googleSetupHint:
      "להפעלת התחברות בלחיצה אחת עם Google, הדבק GOOGLE_CLIENT_ID ב-backend/.env (מ-Google Cloud Console → OAuth Client ID). בינתיים ניתן להתחבר מיד עם קוד אימות ל-Gmail למטה.",
    unidentifiedTooltip: "לא ניתן לזהות את המוצר ברשת (תמונה לא ברורה או ללא התאמה)",
    shelfMapLabel: "מפת זיהוי מדף",
    unidentifiedLabel: "לא זוהו",
    toggleDuplicates: "כפילויות",
    toggleBoxes: "מסגרות",
    toggleOriginal: "מקור",
    shelfMapFooter: "לחץ על מוצר מזוהה לעריכת הפרופיל • עמוד על מסגרת מקווקוות (?) כדי לראות פריטים שלא זוהו",
    studioImg: "סטודיו",
    shelfImg: "מדף",
    webImg: "רשת",
    shelfPriceLbl: "מחיר מדף",
    sellPriceLbl: "מחיר מכירה",
    searchWebBtn: "חפש ברשת",
    enrichedBtn: "עודכן מהרשת",
    noBrandLbl: "ללא מותג",
    highlightsTitle: "יתרונות מרכזיים",
    howToUseTitle: "אופן שימוש",
    specsTitle: "מפרט ופרטים",
    productProfileTitle: "פרופיל מוצר מקצועי",
    welcomeTitle: (name: string, credits: number) => `ברוך הבא, ${name}! יש לך ${credits} קרדיטים חינם`,
    welcomeDesc:
      "האזור האישי שלך נקי ומוכן לעבודה. צלם מדף ישירות מהטלפון או העלה תמונה — המערכת תסנן פריטים מטושטשים, תיצור פרופיל מוצר מקצועי לכל פריט מזוהה ותשלוף תמונות קטלוג מהרשת.",
  },
} as const;

export type Dict = (typeof DICT)["en"];

interface I18nCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Dict;
  dir: "ltr" | "rtl";
}

const I18nContext = createContext<I18nCtx>({
  lang: "en",
  setLang: () => {},
  t: DICT.en,
  dir: "ltr",
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>(detectInitialLang);

  const setLang = (next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const meta = LANG_META[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = meta.dir;
  }, [lang]);

  return (
    <I18nContext.Provider
      value={{
        lang,
        setLang,
        t: DICT[lang] as Dict,
        dir: LANG_META[lang].dir,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n() {
  return useContext(I18nContext);
}

export const LanguageSwitcher: React.FC<{ dark?: boolean }> = ({ dark = false }) => {
  const { lang, setLang } = useI18n();
  const opts: { code: Lang; label: string }[] = [
    { code: "en", label: "EN" },
    { code: "th", label: "ไทย" },
    { code: "he", label: "עב" },
  ];
  return (
    <div
      className={`inline-flex items-center rounded-xl p-0.5 border text-[11px] font-bold ${
        dark
          ? "bg-white/10 border-white/15 text-slate-200"
          : "bg-slate-100 border-slate-200 text-slate-600"
      }`}
      role="group"
      aria-label="Language switcher"
    >
      {opts.map((o) => (
        <button
          key={o.code}
          type="button"
          onClick={() => setLang(o.code)}
          className={`px-2 py-1 rounded-lg transition ${
            lang === o.code
              ? dark
                ? "bg-white text-slate-900 shadow-sm"
                : "bg-white text-indigo-700 shadow-sm"
              : dark
              ? "hover:text-white"
              : "hover:text-slate-900"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
};
