import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Coins,
  CreditCard,
  History,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../api";
import { formatPlanPrice, getPlanLocalized, useI18n } from "../i18n";
import type { WalletStatus } from "../types";

interface Props {
  wallet: WalletStatus;
  shortfallNotice?: string | null;
  onClose: () => void;
  onWalletUpdated: (updated: WalletStatus) => void;
}

const BILLING_COPY = {
  en: {
    checkoutOpened: "Checkout opened in a new tab. Credits are added automatically after payment.",
    creditsAdded: "Credits added successfully.",
    checkoutFailed: "Checkout failed",
    unlimitedBadge: "PRO · ∞",
    unlimitedBanner: "Unlimited Premium VIP plan is active on your account — all exports and direct store uploads are free.",
  },
  th: {
    checkoutOpened: "เปิดหน้าชำระเงินในแท็บใหม่แล้ว เครดิตจะเข้าบัญชีอัตโนมัติหลังชำระเงิน",
    creditsAdded: "เติมเครดิตเรียบร้อยแล้ว",
    checkoutFailed: "ไม่สามารถเปิดหน้าชำระเงินได้",
    unlimitedBadge: "PRO · ∞",
    unlimitedBanner: "บัญชีของคุณใช้งานแพ็กเกจพรีเมียมไม่จำกัด — ส่งออกไฟล์และอัปโหลดขึ้นร้านฟรีทั้งหมด",
  },
  he: {
    checkoutOpened: "דף התשלום נפתח בלשונית חדשה. הקרדיטים יתווספו אוטומטית לאחר התשלום.",
    creditsAdded: "הקרדיטים נוספו בהצלחה.",
    checkoutFailed: "התשלום נכשל",
    unlimitedBadge: "PRO · ∞",
    unlimitedBanner: "מנוי פרמיום ללא הגבלה פעיל בחשבונך — כל הייצואים וההעלאות לחנויות בחינם.",
  },
} as const;

export const BillingModal: React.FC<Props> = ({
  wallet,
  shortfallNotice,
  onClose,
  onWalletUpdated,
}) => {
  const { lang, t } = useI18n();
  const bc = BILLING_COPY[lang];
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCheckout = async (planId: string) => {
    setBuyingId(planId);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const res = await api.checkoutPlan(planId);
      if (res.mode === "live_redirect" && res.checkout_url) {
        window.open(res.checkout_url, "_blank", "noopener,noreferrer");
        setSuccessMsg(bc.checkoutOpened);
      } else {
        setSuccessMsg(res.message || bc.creditsAdded);
        const fresh = await api.getWallet();
        onWalletUpdated(fresh);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : bc.checkoutFailed);
    } finally {
      setBuyingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[92vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">{t.walletTitle}</h2>
              <p className="text-xs text-slate-500">{t.walletSub}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div
              className={`px-3.5 py-1.5 rounded-xl border text-sm font-black flex items-center gap-1.5 ${
                wallet.plan_name === "unlimited"
                  ? "bg-violet-50 border-violet-200 text-violet-900"
                  : "bg-amber-50 border-amber-200 text-amber-900"
              }`}
            >
              {wallet.plan_name === "unlimited" ? (
                <span className="font-mono-num">{bc.unlimitedBadge}</span>
              ) : (
                <>
                  <Coins className="w-4 h-4 text-[#78808A]" />
                  <span className="font-mono-num">{wallet.credits_balance}</span> {t.btnCredits}
                </>
              )}
            </div>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-500">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {shortfallNotice && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-semibold">
              {shortfallNotice}
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {successMsg}
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {wallet.plan_name === "unlimited" && (
            <div className="p-3.5 rounded-[12px] bg-[#111315] text-white text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
              <span>{bc.unlimitedBanner}</span>
            </div>
          )}

          {!wallet.live_checkout_configured && wallet.plan_name !== "unlimited" && (
            <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200/80 text-indigo-900 text-xs flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>{t.sandboxNotice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {wallet.plans.map((plan) => {
              const isPopular = plan.id === "credits_500";
              const loc = getPlanLocalized(plan, lang);
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 ${
                    isPopular
                      ? "border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-500/20"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-black text-base text-slate-900">{loc.name}</h3>
                      {loc.badge && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                          {loc.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">{loc.subtitle}</p>
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-black text-slate-900">
                        {formatPlanPrice(plan, lang)}
                      </span>
                      <span className="text-xs text-slate-500">
                        {plan.billing_type === "monthly" ? t.perMonth : t.oneTime}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5" />+{plan.credits.toLocaleString()} {t.btnCredits}
                    </div>
                    <ul className="space-y-1.5 text-[11px] text-slate-600 pt-1">
                      {loc.features.map((f, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={buyingId !== null}
                    onClick={() => handleCheckout(plan.id)}
                    className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition ${
                      isPopular
                        ? "bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                        : "bg-slate-900 hover:bg-slate-800 text-white"
                    }`}
                  >
                    {buyingId === plan.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CreditCard className="w-4 h-4" />
                    )}
                    {wallet.live_checkout_configured ? t.btnBuyLive : t.btnBuySandbox}
                  </button>
                </div>
              );
            })}
          </div>

          {wallet.ledger.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                <History className="w-4 h-4 text-slate-500" />
                {t.ledgerTitle}
              </div>
              <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                {wallet.ledger.slice(0, 8).map((entry) => (
                  <div
                    key={entry.id}
                    className="px-4 py-2.5 flex items-center justify-between text-xs bg-white"
                  >
                    <span className="text-slate-700 font-medium">{entry.reason}</span>
                    <span
                      className={`font-mono font-bold ${
                        entry.delta >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                      dir="ltr"
                    >
                      {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
