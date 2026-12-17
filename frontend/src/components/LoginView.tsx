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

export const LoginView: React.FC<Props> = ({ onAuthenticated, onBackToLanding }) => {
  const { lang, t } = useI18n();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);

  const [googleClientId, setGoogleClientId] = useState<string>("");
  const [showGoogleSetupNote, setShowGoogleSetupNote] = useState(false);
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

  // Load Google Identity Services button automatically when GOOGLE_CLIENT_ID is configured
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
      setError("Please enter a 6-digit verification code.");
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
        <div className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 p-7 text-white">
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
                <p className="text-xs text-slate-500 mt-1">{t.loginDesc}</p>
              </div>

              {/* 1-Click Google Sign-In Button */}
              {googleClientId ? (
                <div ref={googleBtnRef} className="flex justify-center py-1" />
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowGoogleSetupNote((v) => !v)}
                    className="w-full py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm transition"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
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
                    <span>{t.continueWithGoogle}</span>
                  </button>
                  {showGoogleSetupNote && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                      {t.googleSetupHint}{" "}
                      <a
                        href="https://console.cloud.google.com/apis/credentials"
                        target="_blank"
                        rel="noreferrer"
                        className="underline font-bold text-indigo-700"
                      >
                        Google Cloud Credentials ↗
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink-0 mx-3 text-[11px] font-semibold text-slate-400">
                  {t.orWithEmailCode}
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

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
                <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200/80 text-indigo-900 text-xs leading-relaxed">
                  {infoMessage}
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

          <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-2 text-center text-[11px] text-slate-500">
            <div className="p-2 rounded-xl bg-slate-50">
              <Sparkles className="w-4 h-4 text-indigo-500 mx-auto mb-1" />
              15 {t.btnCredits}
            </div>
            <div className="p-2 rounded-xl bg-slate-50">
              <KeyRound className="w-4 h-4 text-violet-500 mx-auto mb-1" />
              Google / Gmail
            </div>
            <div className="p-2 rounded-xl bg-slate-50">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 mx-auto mb-1" />
              Auto-Publish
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
