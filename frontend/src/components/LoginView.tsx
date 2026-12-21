import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api } from "../api";
import { LanguageSwitcher, useI18n } from "../i18n";
import type { UserProfile } from "../types";

interface Props {
  onAuthenticated: (user: UserProfile) => void;
  onBackToLanding?: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (res: { credential: string }) => void;
          }) => void;
          renderButton: (
            el: HTMLElement,
            opts: { theme?: string; size?: string; width?: number; text?: string; shape?: string }
          ) => void;
        };
      };
    };
  }
}

const GMAIL_REGEX = /^[a-z0-9._%+-]+@(gmail\.com|googlemail\.com)$/i;

const SIGNUP_COPY = {
  en: {
    step1: "1. Enter Gmail",
    step2: "2. Enter 6-digit code",
    step3: "3. Start scanning",
    noPassNote: "No password to remember. Works for both new accounts and returning logins.",
    invalidCodeErr: "Please enter a valid 6-digit verification code.",
    checkSpamHint: "Didn't see the email? Check Promotions or Spam folder (sender: shelfdropai@gmail.com).",
    freePerks: ["15 Free Credits", "Private Account", "Instant Shop Included"],
  },
  th: {
    step1: "1. กรอก Gmail",
    step2: "2. กรอกรหัส 6 หลัก",
    step3: "3. เริ่มสแกนทันที",
    noPassNote: "ไม่ต้องจำรหัสผ่าน ใช้ได้ทั้งสมัครสมาชิกใหม่และเข้าสู่ระบบเดิม",
    invalidCodeErr: "กรุณากรอกรหัสยืนยัน 6 หลักให้ครบถ้วน",
    checkSpamHint: "ไม่พบอีเมล? ลองตรวจดูในโฟลเดอร์โปรโมชั่นหรือสแปม (ผู้ส่ง: shelfdropai@gmail.com)",
    freePerks: ["ฟรี 15 เครดิต", "บัญชีส่วนตัวปลอดภัย", "มีหน้าร้านพร้อมขายฟรี"],
  },
  he: {
    step1: "1. מזינים Gmail",
    step2: "2. מזינים קוד מהמייל",
    step3: "3. מתחילים לסרוק",
    noPassNote: "ללא סיסמה לזכור — מתאים גם להרשמה חדשה וגם לכניסה חוזרת תוך 15 שניות.",
    invalidCodeErr: "נא להזין קוד אימות תקין בן 6 ספרות.",
    checkSpamHint: "לא קיבלת מייל? בדוק בתיקיית קידומי מכירות או ספאם (מאת: shelfdropai@gmail.com).",
    freePerks: ["15 קרדיטים חינם", "חשבון פרטי ומאובטח", "חנות מובנית כלולה"],
  },
} as const;

export const LoginView: React.FC<Props> = ({ onAuthenticated, onBackToLanding }) => {
  const { lang, t } = useI18n();
  const c = SIGNUP_COPY[lang];
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);

  const [googleClientId, setGoogleClientId] = useState<string>("");
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    api
      .getAuthConfig()
      .then((cfg) => {
        if (cfg.google_client_id) {
          setGoogleClientId(cfg.google_client_id);
        }
      })
      .catch(() => {});
  }, []);

  // Load real Google Identity Services button automatically when GOOGLE_CLIENT_ID is configured
  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;

    const initGsi = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          setLoading(true);
          setError(null);
          try {
            const res = await api.googleLogin(response.credential, lang);
            onAuthenticated(res.user);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Google Sign-In failed");
          } finally {
            setLoading(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        width: 360,
        text: "continue_with",
        shape: "pill",
      });
    };

    if (window.google?.accounts?.id) {
      initGsi();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGsi;
    document.head.appendChild(script);
  }, [googleClientId, lang, onAuthenticated]);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim().toLowerCase();
    if (!GMAIL_REGEX.test(trimmed)) {
      setError(t.loginGmailOnlyErr);
      return;
    }

    setLoading(true);
    try {
      const res = await api.requestOtp(trimmed, lang);
      setEmail(res.email);
      setInfoMessage(res.message);
      setDevCode(res.dev_code || null);
      setStep("code");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send code");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanCode = code.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setError(c.invalidCodeErr);
      return;
    }

    setLoading(true);
    try {
      const res = await api.verifyOtp(email, cleanCode, lang);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid code");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-white/10">
        <div className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 p-6 text-white">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
                <Camera className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-black tracking-tight">ShelfDrop AI</h1>
                <p className="text-[11px] text-indigo-100">{t.loginSub}</p>
              </div>
            </div>
            <LanguageSwitcher dark />
          </div>

          <div className="flex items-center gap-2 text-xs bg-white/15 rounded-xl px-3 py-2 backdrop-blur-sm">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-300" />
            <span>{t.loginBadge}</span>
          </div>

          {/* Clear 3-Step Signup Progress */}
          <div className="mt-3.5 grid grid-cols-3 gap-1.5 text-[10px] font-bold">
            <div
              className={`px-2 py-1.5 rounded-lg text-center ${
                step === "email" ? "bg-white text-indigo-700 shadow-sm" : "bg-white/20 text-white"
              }`}
            >
              {c.step1}
            </div>
            <div
              className={`px-2 py-1.5 rounded-lg text-center ${
                step === "code" ? "bg-white text-indigo-700 shadow-sm" : "bg-white/10 text-indigo-100"
              }`}
            >
              {c.step2}
            </div>
            <div className="px-2 py-1.5 rounded-lg text-center bg-white/10 text-indigo-100">
              {c.step3}
            </div>
          </div>
        </div>

        <div className="p-7 space-y-5">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          {step === "email" ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">{t.loginTitle}</h2>
                <p className="text-xs text-slate-500 mt-1">{c.noPassNote}</p>
              </div>

              {/* Real 1-Click Google Sign-In Button (shown ONLY when GOOGLE_CLIENT_ID is active) */}
              {googleClientId && (
                <>
                  <div ref={googleBtnRef} className="flex justify-center py-1" />
                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-slate-200" />
                    <span className="shrink-0 mx-3 text-[11px] font-semibold text-slate-400">
                      {t.orWithEmailCode}
                    </span>
                    <div className="flex-grow border-t border-slate-200" />
                  </div>
                </>
              )}

              <form onSubmit={handleRequestCode} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t.loginEmailLabel}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full ps-10 pe-3.5 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      dir="ltr"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md disabled:opacity-60 transition"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                  )}
                  {t.loginSendBtn}
                </button>
              </form>
            </div>
          ) : (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">{t.loginOtpTitle}</h2>
                <p className="text-xs text-slate-500 mt-1">
                  {t.loginOtpSentTo} <strong className="text-slate-800">{email}</strong>
                </p>
              </div>

              {infoMessage && (
                <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200/80 text-indigo-900 text-xs leading-relaxed space-y-1">
                  <div className="font-semibold">{infoMessage}</div>
                  <div className="text-[11px] text-indigo-700/80">{c.checkSpamHint}</div>
                </div>
              )}

              {devCode && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold text-amber-800">{t.loginDevLabel}</div>
                    <div className="text-2xl font-black tracking-[0.25em] text-amber-950 font-mono mt-0.5">
                      {devCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCode(devCode)}
                    className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shrink-0 transition"
                  >
                    {t.loginFillCode}
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t.loginCodeLabel}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                    className="w-full ps-10 pe-3.5 py-3 rounded-xl border border-slate-200 text-center text-lg font-mono font-bold tracking-[0.35em] focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    dir="ltr"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md disabled:opacity-60 transition"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                {t.loginVerifyBtn}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setCode("");
                    setDevCode(null);
                    setError(null);
                  }}
                  className="text-slate-500 hover:text-slate-800 underline"
                >
                  {t.loginChangeEmail}
                </button>
                <button
                  type="button"
                  onClick={handleRequestCode}
                  className="text-indigo-600 hover:text-indigo-800 font-semibold"
                >
                  {t.loginResend}
                </button>
              </div>
            </form>
          )}

          <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-2 text-center text-[11px] text-slate-600 font-semibold">
            <div className="p-2 rounded-xl bg-slate-50">
              <Sparkles className="w-4 h-4 text-indigo-500 mx-auto mb-1" />
              {c.freePerks[0]}
            </div>
            <div className="p-2 rounded-xl bg-slate-50">
              <ShieldCheck className="w-4 h-4 text-violet-500 mx-auto mb-1" />
              {c.freePerks[1]}
            </div>
            <div className="p-2 rounded-xl bg-slate-50">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 mx-auto mb-1" />
              {c.freePerks[2]}
            </div>
          </div>

          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="w-full text-center text-xs font-semibold text-slate-500 hover:text-indigo-600 transition pt-1"
            >
              {t.loginBackLanding}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
