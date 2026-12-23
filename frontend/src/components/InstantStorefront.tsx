import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  CreditCard,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  ShoppingCart,
  Store,
  X,
} from "lucide-react";
import { api, formatMoney, getActiveProductImage } from "../api";
import { LanguageSwitcher, useI18n } from "../i18n";
import type { ProductItem, StoreOrder, StoreProfile } from "../types";

interface Props {
  slug: string;
}

const SHOP_COPY = {
  en: {
    allCats: "All",
    storeNotFound: "Catalog not found",
    storeNotFoundSub: "This ShelfDrop catalog link does not exist.",
    goHome: "Go to ShelfDrop AI",
    cart: (n: number) => `Cart (${n})`,
    catalogBadge: (n: number) => `Catalog · ${n} items available`,
    searchPh: "Search items in this catalog",
    noProducts: "No items listed in this catalog yet.",
    featured: "Featured",
    addBtn: "Add",
    addToCartBtn: "Add to cart",
    checkoutTitle: (n: number) => `Order request (${n})`,
    orderPlaced: "Order request sent",
    orderThanks: (name: string, total: string, store: string) =>
      `Thank you, ${name}. Your request for ${total} was sent to ${store}.`,
    payCard: "Pay by Card / Apple Pay",
    promptPayTitle: "PromptPay Thailand Transfer",
    amount: "Amount",
    continueShopping: "Continue browsing",
    emptyCart: "Your cart is empty.",
    orderTotal: "Total",
    fullName: "Full name *",
    fullNamePh: "Jane Doe",
    contact: "Phone / WhatsApp / LINE ID *",
    contactPh: "+1 555-0199 or @line_id",
    address: "Delivery address (optional)",
    addressPh: "Street, City, ZIP",
    payMethod: "Preferred payment",
    payDirect: "Confirm via chat / direct",
    payStripe: "Card / Apple Pay (Stripe)",
    payPromptPay: "PromptPay QR (Thailand)",
    payCod: "Cash on delivery",
    noteLbl: "Note (optional)",
    notePh: "Size, color, or pickup preference",
    placeOrderBtn: (total: string) => `Send order request (${total})`,
  },
  th: {
    allCats: "ทั้งหมด",
    storeNotFound: "ไม่พบแคตตาล็อกนี้",
    storeNotFoundSub: "ลิงก์แคตตาล็อก ShelfDrop นี้ไม่มีอยู่ในระบบ",
    goHome: "ไปที่ ShelfDrop AI",
    cart: (n: number) => `ตะกร้า (${n})`,
    catalogBadge: (n: number) => `แคตตาล็อก · มีสินค้า ${n} รายการ`,
    searchPh: "ค้นหาสินค้าในแคตตาล็อกนี้",
    noProducts: "ยังไม่มีสินค้าในแคตตาล็อกนี้",
    featured: "สินค้าแนะนำ",
    addBtn: "เพิ่ม",
    addToCartBtn: "เพิ่มลงตะกร้า",
    checkoutTitle: (n: number) => `ส่งคำสั่งซื้อ (${n} ชิ้น)`,
    orderPlaced: "ส่งคำสั่งซื้อเรียบร้อยแล้ว",
    orderThanks: (name: string, total: string, store: string) =>
      `ขอบคุณคุณ ${name} คำสั่งซื้อยอด ${total} ถูกส่งไปยัง ${store} แล้ว`,
    payCard: "ชำระด้วยบัตร / Apple Pay",
    promptPayTitle: "โอนผ่านพร้อมเพย์ (PromptPay)",
    amount: "ยอดชำระ",
    continueShopping: "เลือกดูสินค้าต่อ",
    emptyCart: "ยังไม่มีสินค้าในตะกร้า",
    orderTotal: "ยอดรวม",
    fullName: "ชื่อ-นามสกุล *",
    fullNamePh: "สมชาย ใจดี",
    contact: "เบอร์โทร / LINE ID / WhatsApp *",
    contactPh: "081-234-5678 หรือ @line_id",
    address: "ที่อยู่จัดส่ง (ไม่บังคับ)",
    addressPh: "บ้านเลขที่ ถนน เขต จังหวัด รหัสไปรษณีย์",
    payMethod: "วิธีชำระเงินที่สะดวก",
    payDirect: "ยืนยันทางแชทกับร้านโดยตรง",
    payStripe: "บัตรเครดิต / Apple Pay (Stripe)",
    payPromptPay: "พร้อมเพย์ QR (PromptPay)",
    payCod: "เก็บเงินปลายทาง",
    noteLbl: "หมายเหตุเพิ่มเติม (ไม่บังคับ)",
    notePh: "ระบุไซส์ สี หรือเวลานัดรับ",
    placeOrderBtn: (total: string) => `ส่งคำสั่งซื้อ (${total})`,
  },
  he: {
    allCats: "הכל",
    storeNotFound: "הקטלוג לא נמצא",
    storeNotFoundSub: "קישור הקטלוג של ShelfDrop אינו קיים.",
    goHome: "חזרה ל-ShelfDrop AI",
    cart: (n: number) => `עגלה (${n})`,
    catalogBadge: (n: number) => `קטלוג · ${n} פריטים זמינים`,
    searchPh: "חפש פריטים בקטלוג",
    noProducts: "אין עדיין פריטים בקטלוג זה.",
    featured: "מומלץ",
    addBtn: "הוסף",
    addToCartBtn: "הוסף לעגלה",
    checkoutTitle: (n: number) => `בקשת הזמנה (${n})`,
    orderPlaced: "בקשת ההזמנה נשלחה",
    orderThanks: (name: string, total: string, store: string) =>
      `תודה ${name}. ההזמנה בסך ${total} נשלחה אל ${store}.`,
    payCard: "תשלום בכרטיס / Apple Pay",
    promptPayTitle: "העברת PromptPay תאילנד",
    amount: "סכום",
    continueShopping: "המשך לגלוש",
    emptyCart: "העגלה ריקה.",
    orderTotal: "סה״כ",
    fullName: "שם מלא *",
    fullNamePh: "ישראל ישראלי",
    contact: "טלפון / WhatsApp / LINE *",
    contactPh: "050-1234567 או @line_id",
    address: "כתובת (אופציונלי)",
    addressPh: "רחוב, עיר, מיקוד",
    payMethod: "אמצעי תשלום מועדף",
    payDirect: "תיאום ישיר מול המוכר בצ׳אט",
    payStripe: "כרטיס אשראי / Apple Pay",
    payPromptPay: "PromptPay QR (תאילנד)",
    payCod: "תשלום במסירה",
    noteLbl: "הערה (אופציונלי)",
    notePh: "מידה, צבע או הנחיות איסוף",
    placeOrderBtn: (total: string) => `שלח בקשת הזמנה (${total})`,
  },
} as const;

export const InstantStorefront: React.FC<Props> = ({ slug }) => {
  const { lang } = useI18n();
  const sc = SHOP_COPY[lang];

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<StoreProfile | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);

  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("__ALL__");
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [showCart, setShowCart] = useState(false);

  const [buyerName, setBuyerName] = useState("");
  const [buyerContact, setBuyerContact] = useState("");
  const [buyerAddress, setBuyerAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("direct_order");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<{
    order: StoreOrder;
    stripe_payment_link: string;
    promptpay_id: string;
  } | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getPublicInstantStore(slug)
      .then((res) => {
        setProfile(res.profile);
        setProducts(res.products);
      })
      .catch((err) => setError(err instanceof Error ? err.message : sc.storeNotFound))
      .finally(() => setLoading(false));
  }, [slug]);

  const categories = useMemo(
    () => ["__ALL__", ...Array.from(new Set(products.map((p) => p.category || "General")))],
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (cat !== "__ALL__" && p.category !== cat) return false;
      if (q && !`${p.title} ${p.brand} ${p.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, cat, search]);

  const cartLines = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([pid, qty]) => {
        const prod = products.find((p) => p.id === pid);
        return prod ? { product: prod, qty } : null;
      })
      .filter(Boolean) as { product: ProductItem; qty: number }[];
  }, [cart, products]);

  const totalCount = cartLines.reduce((acc, l) => acc + l.qty, 0);
  const totalAmount = cartLines.reduce((acc, l) => acc + l.qty * (l.product.sell_price || 0), 0);
  const storeCurrency = products[0]?.sell_currency || profile?.currency || "USD";

  const updateQty = (pid: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[pid] || 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[pid];
      else copy[pid] = next;
      return copy;
    });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || cartLines.length === 0) return;
    setSubmitting(true);
    try {
      const res = await api.placePublicOrder(profile.store_slug, {
        buyer_name: buyerName,
        buyer_contact: buyerContact,
        buyer_address: buyerAddress,
        payment_method: paymentMethod,
        note,
        items: cartLines.map((l) => ({
          product_id: l.product.id,
          title: l.product.title,
          sku: l.product.sku,
          quantity: l.qty,
          unit_price: l.product.sell_price,
          image_url: getActiveProductImage(l.product),
        })),
      });
      setPlacedOrder({
        order: res.order,
        stripe_payment_link: res.stripe_payment_link,
        promptpay_id: res.promptpay_id,
      });
      setCart({});
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6]">
        <Loader2 className="w-7 h-7 animate-spin text-[#111315]" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] p-6">
        <div className="bg-white rounded-[16px] border border-[#111315]/10 p-8 text-center max-w-md space-y-3">
          <Store className="w-9 h-9 text-[#78808A] mx-auto" strokeWidth={1.75} />
          <h1 className="text-lg font-semibold text-[#111315]">{sc.storeNotFound}</h1>
          <p className="text-sm text-[#4B525A]">{error || sc.storeNotFoundSub}</p>
          <a href="/" className="inline-block px-4 py-2.5 rounded-[10px] bg-[#111315] text-white text-xs font-medium">
            {sc.goHome}
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111315] pb-20">
      {/* Quiet Catalog Header */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/92 backdrop-blur-md border-b border-[#111315]/10">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[10px] bg-[#111315] text-white flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h1 className="font-semibold text-base text-[#111315] truncate">{profile.store_name}</h1>
              <p className="text-[11px] text-[#78808A] truncate">{profile.tagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <button
              onClick={() => {
                setPlacedOrder(null);
                setShowCart(true);
              }}
              className="min-h-[40px] px-3.5 rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <ShoppingCart className="w-4 h-4" strokeWidth={1.75} />
              <span>{sc.cart(totalCount)}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Clean Studio Catalog Banner */}
      <section className="bg-[#111315] text-white py-9 px-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-mono-num text-white/70">{sc.catalogBadge(products.length)}</div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">{profile.store_name}</h2>
            <p className="text-sm text-white/70">{profile.tagline}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {profile.line_id && (
              <a
                href={`https://line.me/R/ti/p/~${profile.line_id.replace(/^@/, "")}`}
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] px-3.5 rounded-[10px] bg-[#06C755] hover:opacity-95 text-white text-xs font-medium flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                LINE: {profile.line_id}
              </a>
            )}
            {profile.whatsapp_number && (
              <a
                href={`https://wa.me/${profile.whatsapp_number.replace(/\D/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] px-3.5 rounded-[10px] bg-[#15803D] hover:opacity-95 text-white text-xs font-medium flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Search & Categories */}
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#78808A] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={sc.searchPh}
              className="w-full ps-9 pe-3 py-2.5 rounded-[10px] border border-[#111315]/15 bg-white text-xs focus:outline-none focus:border-[#111315]"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={`px-3.5 py-2 rounded-[8px] text-xs font-medium whitespace-nowrap transition-colors ${
                  cat === c
                    ? "bg-[#111315] text-white"
                    : "bg-white border border-[#111315]/15 text-[#4B525A] hover:bg-[#F3F2EE]"
                }`}
              >
                {c === "__ALL__" ? sc.allCats : c}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        {filtered.length === 0 ? (
          <div className="bg-white rounded-[14px] border border-[#111315]/10 p-12 text-center text-sm text-[#78808A]">
            {sc.noProducts}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {filtered.map((p) => {
              const qtyInCart = cart[p.id] || 0;
              return (
                <div
                  key={p.id}
                  className="bg-white rounded-[14px] border border-[#111315]/10 hover:border-[#111315]/25 transition-colors overflow-hidden flex flex-col"
                >
                  <div
                    onClick={() => setSelectedProduct(p)}
                    className="aspect-square bg-white p-3 cursor-pointer flex items-center justify-center overflow-hidden"
                  >
                    <img
                      src={getActiveProductImage(p)}
                      alt={p.title}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="p-3.5 border-t border-[#111315]/10 flex-1 flex flex-col justify-between gap-2.5">
                    <div onClick={() => setSelectedProduct(p)} className="cursor-pointer space-y-1">
                      <div className="text-[11px] font-medium text-[#78808A]">{p.brand || sc.featured}</div>
                      <h3 className="font-semibold text-xs sm:text-sm text-[#111315] line-clamp-2 leading-snug">
                        {p.title}
                      </h3>
                      {(p.short_summary || p.description) && (
                        <p className="text-[11px] text-[#4B525A] line-clamp-2">
                          {p.short_summary || p.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-base font-semibold font-mono-num text-[#111315]">
                        {formatMoney(p.sell_price, p.sell_currency || storeCurrency)}
                      </span>
                      {qtyInCart > 0 ? (
                        <div className="flex items-center gap-1.5 bg-[#F3F2EE] rounded-[8px] p-1 border border-[#111315]/10">
                          <button
                            onClick={() => updateQty(p.id, -1)}
                            className="p-1 rounded bg-white text-[#111315]"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-mono-num font-semibold px-1">{qtyInCart}</span>
                          <button
                            onClick={() => updateQty(p.id, 1)}
                            className="p-1 rounded bg-[#111315] text-white"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => updateQty(p.id, 1)}
                          className="min-h-[34px] px-3 rounded-[8px] bg-[#111315] hover:bg-[#26292E] text-white text-xs font-medium flex items-center gap-1 transition-colors"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          {sc.addBtn}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Product Detail Quick Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-[#111315]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-[16px] shadow-2xl max-w-2xl w-full overflow-hidden grid grid-cols-1 sm:grid-cols-2 border border-[#111315]/10">
            <div className="bg-[#FAF9F6] p-6 flex items-center justify-center">
              <img
                src={getActiveProductImage(selectedProduct)}
                alt={selectedProduct.title}
                className="max-h-72 object-contain"
              />
            </div>
            <div className="p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-[#78808A]">{selectedProduct.brand}</span>
                  <button
                    onClick={() => setSelectedProduct(null)}
                    className="p-1 rounded-lg hover:bg-[#F3F2EE] text-[#78808A]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <h3 className="text-lg font-semibold text-[#111315] leading-snug">
                  {selectedProduct.title}
                </h3>
                <div className="text-2xl font-semibold font-mono-num text-[#111315]">
                  {formatMoney(selectedProduct.sell_price, selectedProduct.sell_currency || storeCurrency)}
                </div>
                <p className="text-xs text-[#4B525A] leading-relaxed">
                  {selectedProduct.description || selectedProduct.short_summary}
                </p>
                {selectedProduct.highlights && selectedProduct.highlights.length > 0 && (
                  <ul className="space-y-1 text-xs text-[#4B525A] bg-[#FAF9F6] p-3 rounded-[10px] border border-[#111315]/10">
                    {selectedProduct.highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {selectedProduct.specs && (
                  <div className="text-[11px] font-mono-num text-[#78808A]">{selectedProduct.specs}</div>
                )}
              </div>

              <button
                onClick={() => {
                  updateQty(selectedProduct.id, 1);
                  setSelectedProduct(null);
                  setShowCart(true);
                }}
                className="w-full min-h-[44px] rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                {sc.addToCartBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cart & Direct Order Request Drawer */}
      {showCart && (
        <div className="fixed inset-0 z-50 bg-[#111315]/60 backdrop-blur-sm flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#111315]/10 flex items-center justify-between bg-[#FAF9F6]">
              <div className="font-semibold text-base text-[#111315] flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#C93D1D]" />
                {sc.checkoutTitle(totalCount)}
              </div>
              <button onClick={() => setShowCart(false)} className="p-1.5 rounded-lg hover:bg-[#F3F2EE] text-[#78808A]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {placedOrder ? (
                <div className="space-y-4 text-center py-6">
                  <div className="w-12 h-12 rounded-[12px] bg-emerald-50 text-[#15803D] flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <h3 className="text-lg font-semibold text-[#111315]">{sc.orderPlaced}</h3>
                  <div className="text-xs font-mono-num text-[#4B525A] bg-[#F3F2EE] inline-block px-3 py-1 rounded-[8px]">
                    {placedOrder.order.id}
                  </div>
                  <p className="text-sm text-[#4B525A]">
                    {sc.orderThanks(
                      placedOrder.order.buyer_name,
                      formatMoney(placedOrder.order.total_amount, placedOrder.order.currency),
                      profile.store_name
                    )}
                  </p>

                  {placedOrder.stripe_payment_link && (
                    <a
                      href={placedOrder.stripe_payment_link}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full min-h-[44px] rounded-[10px] bg-[#111315] hover:bg-[#26292E] text-white font-medium text-sm flex items-center justify-center gap-2"
                    >
                      <CreditCard className="w-4 h-4" />
                      {sc.payCard}
                    </a>
                  )}

                  {placedOrder.promptpay_id && (
                    <div className="p-4 rounded-[12px] bg-[#FAF9F6] border border-[#111315]/10 text-[#111315] text-xs space-y-1">
                      <div className="font-semibold flex items-center justify-center gap-1.5">
                        <QrCode className="w-4 h-4" />
                        {sc.promptPayTitle}
                      </div>
                      <div className="text-base font-mono-num font-semibold">{placedOrder.promptpay_id}</div>
                      <div>
                        {sc.amount}: {formatMoney(placedOrder.order.total_amount, placedOrder.order.currency)}
                      </div>
                    </div>
                  )}

                  <button
                    onClick={() => setShowCart(false)}
                    className="w-full min-h-[42px] rounded-[10px] border border-[#111315]/15 text-xs font-medium text-[#4B525A]"
                  >
                    {sc.continueShopping}
                  </button>
                </div>
              ) : cartLines.length === 0 ? (
                <div className="text-center py-12 text-sm text-[#78808A]">{sc.emptyCart}</div>
              ) : (
                <>
                  <div className="space-y-2.5">
                    {cartLines.map(({ product, qty }) => (
                      <div
                        key={product.id}
                        className="flex items-center gap-3 p-2.5 rounded-[12px] border border-[#111315]/10 bg-[#FAF9F6]"
                      >
                        <img
                          src={getActiveProductImage(product)}
                          alt={product.title}
                          className="w-12 h-12 rounded-[8px] object-contain bg-white border border-[#111315]/10 p-1"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-[#111315] truncate">{product.title}</div>
                          <div className="text-xs font-mono-num font-semibold text-[#111315]">
                            {formatMoney(product.sell_price * qty, product.sell_currency || storeCurrency)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => updateQty(product.id, -1)}
                            className="p-1.5 rounded bg-white border border-[#111315]/15"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-mono-num font-semibold px-1.5">{qty}</span>
                          <button
                            onClick={() => updateQty(product.id, 1)}
                            className="p-1.5 rounded bg-white border border-[#111315]/15"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="p-3.5 rounded-[12px] bg-[#111315] text-white flex items-center justify-between">
                    <span className="text-xs text-white/70">{sc.orderTotal}</span>
                    <span className="text-lg font-mono-num font-semibold">
                      {formatMoney(totalAmount, storeCurrency)}
                    </span>
                  </div>

                  <form onSubmit={handlePlaceOrder} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-[#111315] mb-1">{sc.fullName}</label>
                      <input
                        type="text"
                        required
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder={sc.fullNamePh}
                        className="w-full px-3 py-2.5 rounded-[10px] border border-[#111315]/15 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#111315] mb-1">{sc.contact}</label>
                      <input
                        type="text"
                        required
                        value={buyerContact}
                        onChange={(e) => setBuyerContact(e.target.value)}
                        placeholder={sc.contactPh}
                        className="w-full px-3 py-2.5 rounded-[10px] border border-[#111315]/15 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#111315] mb-1">{sc.address}</label>
                      <input
                        type="text"
                        value={buyerAddress}
                        onChange={(e) => setBuyerAddress(e.target.value)}
                        placeholder={sc.addressPh}
                        className="w-full px-3 py-2.5 rounded-[10px] border border-[#111315]/15 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#111315] mb-1">{sc.payMethod}</label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-[10px] border border-[#111315]/15 text-xs bg-white"
                      >
                        <option value="direct_order">{sc.payDirect}</option>
                        {profile.stripe_payment_link && <option value="stripe_card">{sc.payStripe}</option>}
                        {profile.promptpay_id && <option value="promptpay_th">{sc.payPromptPay}</option>}
                        <option value="cod">{sc.payCod}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#111315] mb-1">{sc.noteLbl}</label>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder={sc.notePh}
                        className="w-full px-3 py-2.5 rounded-[10px] border border-[#111315]/15 text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[46px] rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      {sc.placeOrderBtn(formatMoney(totalAmount, storeCurrency))}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
