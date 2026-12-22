import React, { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { api } from "../api";
import { LanguageSwitcher, useI18n, type Lang } from "../i18n";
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
            opts: {
              theme?: string;
              size?: string;
              width?: number;
              text?: string;
              shape?: string;
            }
          ) => void;
        };
      };
    };
  }
}

const GMAIL_REGEX = /^[a-z0-9._%+-]+@(gmail\.com|googlemail\.com)$/i;

const MODAL_COPY: Record<
  Lang,
  {
    title: string;
    otpTitle: string;
    googleBtn: string;
    or: string;
    emailPlaceholder: string;
    continueBtn: string;
    verifyBtn: string;
    otpSub: string;
    codePlaceholder: string;
    changeEmail: string;
    resend: string;
    googleFallbackHint: string;
    invalidCodeErr: string;
    footer: string;
    creditsNote: string;
  }
> = {
  en: {
    title: "Sign in or sign up",
    otpTitle: "Enter verification code",
    googleBtn: "Continue with Google",
    or: "OR",
    emailPlaceholder: "Gmail address (you@gmail.com)",
    continueBtn: "Continue",
    verifyBtn: "Continue",
    otpSub: "We sent a 6-digit code to",
    codePlaceholder: "6-digit code",
    changeEmail: "Use another Gmail",
    resend: "Resend code",
    googleFallbackHint: "Enter your Gmail below to receive a 1-step login code instantly.",
    invalidCodeErr: "Please enter a valid 6-digit code.",
    footer: "By continuing, you agree to ShelfDrop AI Terms of Service and Privacy Policy.",
    creditsNote: "15 free credits included · Gmail accounts only",
  },
  th: {
    title: "เข้าสู่ระบบ หรือ สมัครสมาชิก",
    otpTitle: "กรอกรหัสยืนยัน 6 หลัก",
    googleBtn: "ดำเนินการต่อด้วย Google",
    or: "หรือ",
    emailPlaceholder: "อีเมล Gmail (you@gmail.com)",
    continueBtn: "ดำเนินการต่อ",
    verifyBtn: "ยืนยันและเข้าใช้งาน",
    otpSub: "ส่งรหัส 6 หลักไปที่",
    codePlaceholder: "รหัส 6 หลัก",
    changeEmail: "เปลี่ยนอีเมล Gmail",
    resend: "ส่งรหัสอีกครั้ง",
    googleFallbackHint: "กรอก Gmail ด้านล่างเพื่อรับรหัสเข้าใช้งานแบบไม่ต้องจำรหัสผ่านทันที",
    invalidCodeErr: "กรุณากรอกรหัสยืนยัน 6 หลักให้ครบ",
    footer: "การดำเนินการต่อถือว่าคุณยอมรับเงื่อนไขการให้บริการและนโยบายความเป็นส่วนตัวของ ShelfDrop AI",
    creditsNote: "รับฟรี 15 เครดิตทันที · รองรับเฉพาะบัญชี Gmail",
  },
  he: {
    title: "כניסה או הרשמה",
    otpTitle: "הזן קוד אימות מהמייל",
    googleBtn: "המשך עם Google",
    or: "או",
    emailPlaceholder: "כתובת Gmail (you@gmail.com)",
    continueBtn: "המשך",
    verifyBtn: "אימות וכניסה",
    otpSub: "שלחנו קוד בן 6 ספרות לכתובת",
    codePlaceholder: "קוד בן 6 ספרות",
    changeEmail: "החלף כתובת Gmail",
    resend: "שלח קוד שוב",
    googleFallbackHint: "הזן את כתובת ה-Gmail שלך למטה לקבלת קוד כניסה מיידי תוך שניות.",
    invalidCodeErr: "נא להזין קוד תקין בן 6 ספרות.",
    footer: "בהמשך הכניסה הנך מאשר את תנאי השימוש ומדיניות הפרטיות של ShelfDrop AI.",
    creditsNote: "15 קרדיטים חינם בהצטרפות · חשבונות Gmail בלבד",
  },
};

export const LoginView: React.FC<Props> = ({ onAuthenticated, onBackToLanding }) => {
  const { lang, t } = useI18n();
  const c = MODAL_COPY[lang];
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subtleHint, setSubtleHint] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);

  const [googleClientId, setGoogleClientId] = useState<string>("");
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const codeInputRef = useRef<HTMLInputElement | null>(null);

  // Close smoothly with Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onBackToLanding) {
        onBackToLanding();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBackToLanding]);

  // Autofocus input when step changes
  useEffect(() => {
    if (step === "code") {
      setTimeout(() => codeInputRef.current?.focus(), 60);
    }
  }, [step]);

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

  // Load real Google Identity Services button when GOOGLE_CLIENT_ID is configured
  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current || step !== "email") return;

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
        theme: "filled_black",
        size: "large",
        width: 356,
        text: "continue_with",
        shape: "rectangular",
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
  }, [googleClientId, lang, onAuthenticated, step]);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubtleHint(null);
    const trimmed = email.trim().toLowerCase();
    if (!GMAIL_REGEX.test(trimmed)) {
      setError(t.loginGmailOnlyErr);
      return;
    }

    setLoading(true);
    try {
      const res = await api.requestOtp(trimmed, lang);
      setEmail(res.email);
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[3px] animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && onBackToLanding) {
          onBackToLanding();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-[420px] rounded-2xl bg-[#1b1d22] border border-[#2f333c] text-slate-100 shadow-[0_24px_70px_rgba(0,0,0,0.65)] px-8 pt-10 pb-7 animate-modal-pop"
      >
        {/* Top bar: sleek Language Switcher + Close X */}
        <div className="absolute top-3.5 inset-x-4 flex items-center justify-between">
          <LanguageSwitcher dark />
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              aria-label="Close"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Heading */}
        <h2 className="text-[26px] font-bold tracking-tight text-center text-white mt-5 mb-6">
          {step === "email" ? c.title : c.otpTitle}
        </h2>

        {error && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-medium text-center">
            {error}
          </div>
        )}

        {step === "email" ? (
          <div className="space-y-5">
            {/* Continue with Google button */}
            {googleClientId ? (
              <div ref={googleBtnRef} className="flex justify-center min-h-[44px]" />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSubtleHint(c.googleFallbackHint);
                  emailInputRef.current?.focus();
                }}
                className="w-full h-11 rounded-xl border border-[#3a3f4a] bg-[#202329] hover:bg-[#272b33] hover:border-[#4b5160] text-slate-100 text-sm font-semibold flex items-center justify-center gap-2.5 transition"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.615 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.64 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>{c.googleBtn}</span>
              </button>
            )}

            {/* OR Divider */}
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-[#2f333c]" />
              <span className="text-[11px] font-medium tracking-wider text-slate-400 uppercase">
                {c.or}
              </span>
              <div className="h-px flex-1 bg-[#2f333c]" />
            </div>

            {subtleHint && (
              <div className="px-3 py-2 rounded-lg bg-blue-500/10 border border-blue-500/25 text-blue-200 text-[11px] text-center leading-relaxed">
                {subtleHint}
              </div>
            )}

            {/* Email Input + Light Continue Button */}
            <form onSubmit={handleRequestCode} className="space-y-4">
              <input
                ref={emailInputRef}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={c.emailPlaceholder}
                className="w-full h-11 px-3.5 rounded-xl bg-[#16181d] border border-[#3a3f4a] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/35 transition"
                dir="ltr"
              />

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-[#e2e5ea] hover:bg-white text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {c.continueBtn}
              </button>
            </form>
          </div>
        ) : (
          <form onSubmit={handleVerifyCode} className="space-y-4">
            <p className="text-xs text-slate-400 text-center -mt-3 mb-2">
              {c.otpSub}{" "}
              <span className="text-slate-200 font-semibold" dir="ltr">
                {email}
              </span>
            </p>

            {devCode && (
              <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-between gap-2">
                <span className="text-sm font-mono font-bold tracking-[0.2em] text-amber-200">
                  {devCode}
                </span>
                <button
                  type="button"
                  onClick={() => setCode(devCode)}
                  className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-bold"
                >
                  {t.loginFillCode}
                </button>
              </div>
            )}

            <input
              ref={codeInputRef}
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder={c.codePlaceholder}
              className="w-full h-12 px-3.5 rounded-xl bg-[#16181d] border border-[#3a3f4a] text-center text-lg font-mono font-bold tracking-[0.35em] text-white placeholder:text-slate-500 placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/35 transition"
              dir="ltr"
            />

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl bg-[#e2e5ea] hover:bg-white text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {c.verifyBtn}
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
                className="text-slate-400 hover:text-white underline underline-offset-2 transition"
              >
                {c.changeEmail}
              </button>
              <button
                type="button"
                onClick={handleRequestCode}
                className="text-slate-300 hover:text-white underline underline-offset-2 transition"
              >
                {c.resend}
              </button>
            </div>
          </form>
        )}

        {/* Clean subtle perks + terms footer */}
        <div className="mt-6 text-center space-y-2.5">
          <div className="text-[11px] font-medium text-slate-300">{c.creditsNote}</div>
          <p className="text-[11px] text-slate-500 leading-relaxed">{c.footer}</p>
        </div>
      </div>
    </div>
  );
};
