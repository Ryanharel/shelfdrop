import React from "react";
import { CheckCircle2, ExternalLink, X } from "lucide-react";
import type { ExportCsvFormat } from "../api";
import { useI18n, type Lang } from "../i18n";

interface Props {
  format: ExportCsvFormat;
  onClose: () => void;
}

interface GuideEntry {
  title: string;
  steps: string[];
  linkLabel?: string;
  linkUrl?: string;
}

const IMPORT_GUIDES: Record<Lang, Record<ExportCsvFormat, GuideEntry>> = {
  en: {
    shopify: {
      title: "Shopify CSV downloaded",
      steps: [
        "Open Shopify Admin and click Products in the left menu.",
        "Click Import in the top right corner and choose the CSV file.",
        "Confirm the preview to publish titles, variants, prices, and image URLs.",
      ],
      linkLabel: "Open Shopify Admin",
      linkUrl: "https://admin.shopify.com/",
    },
    whatnot: {
      title: "Whatnot CSV downloaded",
      steps: [
        "Open Whatnot Seller Hub and select Inventory (or open a specific live show).",
        "Click the cloud upload icon in the top right corner.",
        "Drop the CSV file to load listings with SKUs, costs, shipping profiles, and up to 8 images.",
      ],
      linkLabel: "Open Whatnot Seller Hub",
      linkUrl: "https://www.whatnot.com/dashboard",
    },
    shopee: {
      title: "Shopee / Lazada CSV downloaded",
      steps: [
        "Open Shopee Seller Centre or Lazada Seller Center.",
        "Go to My Products → Batch Tools → Mass Upload.",
        "Upload the CSV file. UTF-8 BOM encoding keeps Thai and English characters intact.",
      ],
      linkLabel: "Open Shopee TH Seller Centre",
      linkUrl: "https://seller.shopee.co.th/",
    },
    ebay: {
      title: "eBay US CSV downloaded",
      steps: [
        "Open eBay Seller Hub and go to Reports → Uploads.",
        "Click Upload template and select the downloaded CSV file.",
        "Review created drafts and publish your listings.",
      ],
      linkLabel: "Open eBay Seller Hub",
      linkUrl: "https://www.ebay.com/sh/reports/uploads",
    },
    amazon: {
      title: "Amazon CSV downloaded",
      steps: [
        "Open Amazon Seller Central and go to Catalog → Add Products via Upload.",
        "Select Upload your Spreadsheet and choose the CSV file.",
        "Check Processing Summary to review imported SKUs and EAN/UPC barcodes.",
      ],
      linkLabel: "Open Amazon Seller Central",
      linkUrl: "https://sellercentral.amazon.com/",
    },
    woocommerce: {
      title: "WooCommerce CSV downloaded",
      steps: [
        "Open WordPress Admin and go to Products → All Products.",
        "Click Import at the top and choose the CSV file.",
        "Map columns automatically and run the importer.",
      ],
    },
    excel: {
      title: "Master Excel CSV downloaded",
      steps: [
        "Open the file directly in Microsoft Excel or Google Sheets.",
        "All SKUs, costs, sell prices, net profit estimates, and image URLs are formatted in UTF-8.",
        "Share with your team or import into any custom inventory system.",
      ],
    },
  },
  th: {
    shopify: {
      title: "ดาวน์โหลดไฟล์ Shopify CSV แล้ว",
      steps: [
        "เข้า Shopify Admin แล้วไปที่เมนู Products ด้านซ้าย",
        "กดปุ่ม Import มุมขวาบนและเลือกไฟล์ CSV ที่ดาวน์โหลด",
        "ตรวจสอบตัวอย่างแล้วกดนำเข้าสินค้าพร้อมรูปภาพทันที",
      ],
      linkLabel: "เปิด Shopify Admin",
      linkUrl: "https://admin.shopify.com/",
    },
    whatnot: {
      title: "ดาวน์โหลดไฟล์ Whatnot CSV แล้ว",
      steps: [
        "เข้า Whatnot Seller Hub แล้วเลือก Inventory หรือไลฟ์ที่ต้องการ",
        "กดไอคอนรูปก้อนเมฆ (Upload) มุมขวาบน",
        "อัปโหลดไฟล์ CSV เพื่อเพิ่มสินค้าพร้อม SKU ต้นทุน และรูปภาพสูงสุด 8 มุม",
      ],
      linkLabel: "เปิด Whatnot Seller Hub",
      linkUrl: "https://www.whatnot.com/dashboard",
    },
    shopee: {
      title: "ดาวน์โหลดไฟล์ Shopee / Lazada CSV แล้ว",
      steps: [
        "เข้าสู่ Shopee Seller Centre หรือ Lazada Seller Center",
        "ไปที่ สินค้าของฉัน → อัปโหลดสินค้าแบบชุด (Mass Upload)",
        "เลือกไฟล์ CSV ระบบเข้ารหัส UTF-8 ภาษาไทยไม่เพี้ยน",
      ],
      linkLabel: "เปิด Shopee TH Seller Centre",
      linkUrl: "https://seller.shopee.co.th/",
    },
    ebay: {
      title: "ดาวน์โหลดไฟล์ eBay US CSV แล้ว",
      steps: [
        "เข้า eBay Seller Hub แล้วไปที่ Reports → Uploads",
        "กด Upload template แล้วเลือกไฟล์ CSV",
        "ตรวจสอบรายการและกดเผยแพร่สินค้า",
      ],
      linkLabel: "เปิด eBay Seller Hub",
      linkUrl: "https://www.ebay.com/sh/reports/uploads",
    },
    amazon: {
      title: "ดาวน์โหลดไฟล์ Amazon CSV แล้ว",
      steps: [
        "เข้า Amazon Seller Central → Catalog → Add Products via Upload",
        "เลือกอัปโหลดไฟล์สเปรดชีต CSV ที่ดาวน์โหลดไว้",
        "ตรวจสอบสถานะการนำเข้าในแท็บ Processing Summary",
      ],
      linkLabel: "เปิด Amazon Seller Central",
      linkUrl: "https://sellercentral.amazon.com/",
    },
    woocommerce: {
      title: "ดาวน์โหลดไฟล์ WooCommerce CSV แล้ว",
      steps: [
        "เข้า WordPress Admin → Products → All Products",
        "กดปุ่ม Import ด้านบนและเลือกไฟล์ CSV",
        "กด Run the importer เพื่อนำเข้าสินค้าทั้งหมด",
      ],
    },
    excel: {
      title: "ดาวน์โหลดไฟล์ Excel CSV แล้ว",
      steps: [
        "เปิดไฟล์ใน Microsoft Excel หรือ Google Sheets ได้ทันที",
        "มีข้อมูลครบทั้ง SKU ต้นทุน ราคาขาย กำไรสุทธิ และลิงก์ภาพสินค้า",
        "ส่งต่อให้ทีมงานหรืออัปโหลดเข้าระบบสต็อกของคุณได้เลย",
      ],
    },
  },
  he: {
    shopify: {
      title: "קובץ Shopify CSV הורד בהצלחה",
      steps: [
        "היכנס ל-Shopify Admin ולחץ על Products בתפריט הצד.",
        "לחץ על Import בפינה העליונה ובחר את קובץ ה-CSV שירד.",
        "אשר את התצוגה המקדימה כדי לפרסם מוצרים, מידות, מחירים ותמונות.",
      ],
      linkLabel: "פתח את Shopify Admin",
      linkUrl: "https://admin.shopify.com/",
    },
    whatnot: {
      title: "קובץ Whatnot CSV הורד בהצלחה",
      steps: [
        "היכנס ל-Whatnot Seller Hub ובחר Inventory (או שידור לייב ספציפי).",
        "לחץ על אייקון הענן בפינה הימנית העליונה.",
        "גרור את הקובץ לייבוא כל המוצרים עם SKU, עלות, פרופיל משלוח ועד 8 תמונות.",
      ],
      linkLabel: "פתח את Whatnot Seller Hub",
      linkUrl: "https://www.whatnot.com/dashboard",
    },
    shopee: {
      title: "קובץ Shopee / Lazada CSV הורד בהצלחה",
      steps: [
        "היכנס ל-Shopee Seller Centre או Lazada Seller Center.",
        "עבור אל My Products ← Batch Tools ← Mass Upload.",
        "העלה את הקובץ (מקודד UTF-8 BOM כך שגם עברית ותאילנדית נפתחות נקי).",
      ],
      linkLabel: "פתח את Shopee TH Seller Centre",
      linkUrl: "https://seller.shopee.co.th/",
    },
    ebay: {
      title: "קובץ eBay US CSV הורד בהצלחה",
      steps: [
        "היכנס ל-eBay Seller Hub ועבור אל Reports ← Uploads.",
        "לחץ Upload template ובחר את הקובץ שירד.",
        "עבור על הטיוטות שנוצרו ופרסם למכירה.",
      ],
      linkLabel: "פתח את eBay Seller Hub",
      linkUrl: "https://www.ebay.com/sh/reports/uploads",
    },
    amazon: {
      title: "קובץ Amazon CSV הורד בהצלחה",
      steps: [
        "היכנס ל-Amazon Seller Central ועבור אל Catalog ← Add Products via Upload.",
        "בחר Upload your Spreadsheet והעלה את קובץ ה-CSV.",
        "בדוק ב-Processing Summary את כל ה-SKU והברקודים שנקלטו.",
      ],
      linkLabel: "פתח את Amazon Seller Central",
      linkUrl: "https://sellercentral.amazon.com/",
    },
    woocommerce: {
      title: "קובץ WooCommerce CSV הורד בהצלחה",
      steps: [
        "היכנס ל-WordPress Admin ← Products ← All Products.",
        "לחץ Import למעלה ובחר את קובץ ה-CSV.",
        "אשר את מיפוי העמודות והרץ את הייבוא.",
      ],
    },
    excel: {
      title: "קובץ Excel CSV הורד בהצלחה",
      steps: [
        "פתח ישירות ב-Microsoft Excel או Google Sheets.",
        "כולל SKU, עלות, מחיר מכירה, רווח נקי משוער וקישורי תמונות HTTPS.",
        "ניתן לשתף עם הצוות או לייבא לכל מערכת מלאי.",
      ],
    },
  },
};

export const CsvImportHelperModal: React.FC<Props> = ({ format, onClose }) => {
  const { lang } = useI18n();
  const guide = IMPORT_GUIDES[lang][format];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111315]/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-[16px] border border-[#111315]/15 shadow-xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
            <h3 className="text-base font-semibold text-[#111315]">{guide.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import guide"
            className="p-1.5 rounded-[8px] text-[#78808A] hover:bg-[#F3F2EE]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-2.5 text-sm text-[#4B525A] list-decimal ps-5">
          {guide.steps.map((s, idx) => (
            <li key={idx} className="leading-relaxed">
              {s}
            </li>
          ))}
        </ol>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#111315]/10">
          {guide.linkUrl && guide.linkLabel && (
            <a
              href={guide.linkUrl}
              target="_blank"
              rel="noreferrer"
              className="min-h-[40px] px-4 rounded-[10px] bg-[#111315] hover:bg-[#26292E] text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <span>{guide.linkLabel}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-[10px] border border-[#111315]/15 bg-[#FAF9F6] hover:bg-[#F3F2EE] text-[#111315] text-xs font-medium transition-colors"
          >
            {lang === "he" ? "סגור" : lang === "th" ? "ปิด" : "Done"}
          </button>
        </div>
      </div>
    </div>
  );
};
