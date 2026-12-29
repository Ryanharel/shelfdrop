import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, Mail, X } from "lucide-react";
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
    subtitle: string;
    otpTitle: string;
    or: string;
    emailLabel: string;
    emailPlaceholder: string;
    continueBtn: string;
    verifyBtn: string;
    otpSub: string;
    spamTip: string;
    codePlaceholder: string;
    changeEmail: string;
    resend: string;
    resendWait: (s: number) => string;
    resentOk: string;
    invalidCodeErr: string;
    footer: string;
    privacyLink: string;
    creditsNote: string;
  }
> = {
  en: {
    title: "Sign in or create account",
    subtitle: "Enter your Gmail address. We send a 6-digit sign-in code in seconds, with no password to remember.",
    otpTitle: "Enter your 6-digit code",
    or: "OR",
    emailLabel: "Gmail address",
    emailPlaceholder: "you@gmail.com",
    continueBtn: "Send 6-digit code",
    verifyBtn: "Verify and continue",
    otpSub: "Code sent to",
    spamTip: "Check Promotions or Spam if it does not arrive within 30 seconds.",
    codePlaceholder: "6-digit code",
    changeEmail: "Use another Gmail",
    resend: "Resend code",
    resendWait: (s) => `Resend in ${s}s`,
    resentOk: "A new 6-digit code was sent to your Gmail.",
    invalidCodeErr: "Please enter a valid 6-digit code.",
    footer: "By continuing, you agree to ShelfDrop AI",
    privacyLink: "Privacy Policy",
    creditsNote: "15 free credits included on new accounts",
  },
  th: {
    title: "เข้าสู่ระบบ หรือ สมัครสมาชิก",
    subtitle: "กรอกอีเมล Gmail ระบบจะส่งรหัส 6 หลักให้ทันที ไม่ต้องตั้งรหัสผ่าน",
    otpTitle: "กรอกรหัสยืนยัน 6 หลัก",
    or: "หรือ",
    emailLabel: "อีเมล Gmail",
    emailPlaceholder: "you@gmail.com",
    continueBtn: "ส่งรหัสยืนยัน 6 หลัก",
    verifyBtn: "ยืนยันและเข้าใช้งาน",
    otpSub: "ส่งรหัสไปที่",
    spamTip: "หากไม่พบภายใน 30 วินาที กรุณาตรวจในโฟลเดอร์โปรโมชั่นหรือสแปม",
    codePlaceholder: "รหัส 6 หลัก",
    changeEmail: "เปลี่ยนอีเมล Gmail",
    resend: "ส่งรหัสอีกครั้ง",
    resendWait: (s) => `ส่งใหม่ได้ใน ${s} วิ`,
    resentOk: "ส่งรหัส 6 หลักใหม่ไปยัง Gmail ของคุณแล้ว",
    invalidCodeErr: "กรุณากรอกรหัสยืนยัน 6 หลักให้ครบ",
    footer: "การดำเนินการต่อถือว่าคุณยอมรับ",
    privacyLink: "นโยบายความเป็นส่วนตัว",
    creditsNote: "บัญชีใหม่รับฟรี 15 เครดิตทันที",
  },
  he: {
    title: "כניסה או הרשמה",
    subtitle: "הזן כתובת Gmail ונשלח קוד בן 6 ספרות תוך שניות. ללא צורך בסיסמה.",
    otpTitle: "הזן קוד אימות מהמייל",
    or: "או",
    emailLabel: "כתובת Gmail",
    emailPlaceholder: "you@gmail.com",
    continueBtn: "שלח קוד אימות למייל",
    verifyBtn: "אימות וכניסה",
    otpSub: "הקוד נשלח אל",
    spamTip: "אם המייל לא הגיע תוך 30 שניות, בדוק גם בתיקיית קידומי מכירות או ספאם.",
    codePlaceholder: "קוד בן 6 ספרות",
    changeEmail: "החלף כתובת Gmail",
    resend: "שלח קוד שוב",
    resendWait: (s) => `שליחה חוזרת בעוד ${s} שנ׳`,
    resentOk: "קוד אימות חדש נשלח ל-Gmail שלך.",
    invalidCodeErr: "נא להזין קוד תקין בן 6 ספרות.",
    footer: "בהמשך הכניסה הנך מאשר את",
    privacyLink: "מדיניות הפרטיות",
    creditsNote: "15 קרדיטים חינם בהרשמה ראשונה",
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
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [devCode, setDevCode] = useState<string | null>(null);

  const [googleClientId, setGoogleClientId] = useState<string>("");
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const codeInputRef = useRef<HTMLInputElement | null>(null);

  // Close with Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onBackToLanding) onBackToLanding();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBackToLanding]);

  // Autofocus on step transition
  useEffect(() => {
    if (step === "code") {
      setTimeout(() => codeInputRef.current?.focus(), 60);
    } else {
      setTimeout(() => emailInputRef.current?.focus(), 60);
    }
  }, [step]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  useEffect(() => {
    api
      .getAuthConfig()
      .then((cfg) => {
        if (cfg.google_client_id) setGoogleClientId(cfg.google_client_id);
      })
      .catch(() => {});
  }, []);

  // Render real Google Identity Services button ONLY when GOOGLE_CLIENT_ID is configured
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

  const sendOtp = async (isResend = false) => {
    setError(null);
    setInfoNotice(null);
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
      setResendCooldown(30);
      if (isResend) {
        setInfoNotice(c.resentOk);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send verification code");
    } finally {
      setLoading(false);
    }
  };

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendOtp(false);
  };

  const submitVerify = async (rawCode: string) => {
    setError(null);
    const cleanCode = rawCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setError(c.invalidCodeErr);
      return;
    }

    setLoading(true);
    try {
      const res = await api.verifyOtp(email, cleanCode, lang);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : c.invalidCodeErr);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitVerify(code);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[3px] animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && onBackToLanding) onBackToLanding();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-[420px] rounded-[16px] bg-[#16181d] border border-[#2f333c] text-slate-100 shadow-[0_24px_70px_rgba(0,0,0,0.65)] px-7 pt-10 pb-7 animate-modal-pop"
      >
        {/* Top bar: Language Switcher + Close X */}
        <div className="absolute top-3.5 inset-x-4 flex items-center justify-between">
          <LanguageSwitcher dark />
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              aria-label="Close"
              className="p-1.5 rounded-[8px] text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Heading */}
        <div className="text-center mt-5 mb-5 space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {step === "email" ? c.title : c.otpTitle}
          </h2>
          {step === "email" && (
            <p className="text-xs text-slate-400 leading-relaxed">{c.subtitle}</p>
          )}
        </div>

        {error && (
          <div className="mb-4 px-3.5 py-2.5 rounded-[10px] bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-medium text-center">
            {error}
          </div>
        )}

        {infoNotice && (
          <div className="mb-4 px-3.5 py-2.5 rounded-[10px] bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-xs font-medium flex items-center justify-center gap-1.5 text-center">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{infoNotice}</span>
          </div>
        )}

        {step === "email" ? (
          <div className="space-y-4">
            {/* Only show Google Identity Services button when live GOOGLE_CLIENT_ID is configured */}
            {googleClientId && (
              <>
                <div ref={googleBtnRef} className="flex justify-center min-h-[44px]" />
                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-[#2f333c]" />
                  <span className="text-[11px] font-medium text-slate-400">{c.or}</span>
                  <div className="h-px flex-1 bg-[#2f333c]" />
                </div>
              </>
            )}

            <form onSubmit={handleRequestCode} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {c.emailLabel}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={emailInputRef}
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={c.emailPlaceholder}
                    className="w-full h-11 ps-10 pe-3.5 rounded-[10px] bg-[#111315] border border-[#3a3f4a] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#C93D1D] transition-colors"
                    dir="ltr"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {c.continueBtn}
              </button>
            </form>
          </div>
        ) : (
          <form onSubmit={handleVerifyCode} className="space-y-4">
            <div className="text-center space-y-1 -mt-2">
              <p className="text-xs text-slate-300">
                {c.otpSub}{" "}
                <span className="text-white font-semibold" dir="ltr">
                  {email}
                </span>
              </p>
              <p className="text-[11px] text-slate-400">{c.spamTip}</p>
            </div>

            {devCode && (
              <div className="px-3.5 py-2.5 rounded-[10px] bg-amber-500/15 border border-amber-400/35 flex items-center justify-between gap-2">
                <span className="text-sm font-mono font-semibold tracking-[0.2em] text-amber-200">
                  {devCode}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCode(devCode);
                    submitVerify(devCode);
                  }}
                  className="px-2.5 py-1 rounded-[8px] bg-amber-400 text-slate-950 text-[11px] font-semibold"
                >
                  {t.loginFillCode}
                </button>
              </div>
            )}

            <input
              ref={codeInputRef}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={code}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(digits);
                if (error) setError(null);
                if (digits.length === 6 && !loading) {
                  submitVerify(digits);
                }
              }}
              placeholder={c.codePlaceholder}
              className="w-full h-12 px-3.5 rounded-[10px] bg-[#111315] border border-[#3a3f4a] text-center text-xl font-mono-num font-semibold tracking-[0.35em] text-white placeholder:text-slate-500 placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:border-[#C93D1D] transition-colors"
              dir="ltr"
            />

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-[10px] bg-[#C93D1D] hover:bg-[#AD3216] text-white font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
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
                  setInfoNotice(null);
                }}
                className="text-slate-400 hover:text-white underline underline-offset-2 transition-colors"
              >
                {c.changeEmail}
              </button>
              <button
                type="button"
                disabled={loading || resendCooldown > 0}
                onClick={() => sendOtp(true)}
                className="text-slate-300 hover:text-white underline underline-offset-2 disabled:opacity-50 disabled:no-underline transition-colors"
              >
                {resendCooldown > 0 ? c.resendWait(resendCooldown) : c.resend}
              </button>
            </div>
          </form>
        )}

        {/* Footer */}
        <div className="mt-6 text-center space-y-2">
          <div className="text-xs font-medium text-slate-300">{c.creditsNote}</div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            {c.footer}{" "}
            <a href="/privacy" className="text-slate-300 underline hover:text-white">
              {c.privacyLink}
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
};
