"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  setupAndRenderRecaptcha,
  sendPhoneOtpFirebaseWeb,
  formatIndianPhoneE164,
  mapFirebasePhoneError,
} from "@/lib/firebase";
import { ConfirmationResult, RecaptchaVerifier } from "firebase/auth";
import { Phone, Lock, Eye, EyeOff, Loader2, ArrowLeft } from "lucide-react";

function AstrologerLoginScreenContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get("redirect") || "/dashboard";
  const { login, firebaseAuth } = useAuth();

  // Screen states
  const [isPhoneMode, setIsPhoneMode] = useState(false); // default password mode for instant login
  const [isOtpStep, setIsOtpStep] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Form states
  const [phoneInput, setPhoneInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const isSendingOtpRef = useRef<boolean>(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    return () => {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!emailInput.trim() || !passwordInput) {
      setErrorMessage("Please enter your email/phone and password.");
      return;
    }

    try {
      setIsLoading(true);
      const isPhone = /^\+?[0-9]{10,13}$/.test(emailInput.trim());
      await login({
        email: isPhone ? undefined : emailInput.trim(),
        phone: isPhone ? emailInput.trim() : undefined,
        password: passwordInput,
      });

      router.replace(redirectUrl);
    } catch (err: any) {
      setErrorMessage(err.message || "Invalid credentials. Please verify and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const dispatchFirebaseOtp = async () => {
    if (isSendingOtpRef.current) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    let formattedPhone = "";
    try {
      formattedPhone = formatIndianPhoneE164(phoneInput);
    } catch (fmtErr: any) {
      setErrorMessage(fmtErr.message || "Please enter a valid 10-digit Indian mobile number.");
      return;
    }

    try {
      isSendingOtpRef.current = true;
      setIsLoading(true);

      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaVerifierRef.current = null;
      }

      const verifier = await setupAndRenderRecaptcha("astrologer-recaptcha-container", () => {
        setErrorMessage("reCAPTCHA verification expired. Please try sending the OTP again.");
      });
      recaptchaVerifierRef.current = verifier;

      const confirmation = await sendPhoneOtpFirebaseWeb(formattedPhone, verifier);
      setConfirmationResult(confirmation);
      setIsOtpStep(true);
      setResendCooldown(60);
      setSuccessMessage(`OTP sent successfully to ${formattedPhone}`);
    } catch (firebaseErr: any) {
      console.error("[Astrologer Firebase Phone Auth] SMS send failed:", {
        code: firebaseErr?.code,
        message: firebaseErr?.message,
        err: firebaseErr,
      });
      const mapped = mapFirebasePhoneError(firebaseErr);
      setErrorMessage(mapped.code && mapped.code !== "auth/unknown" ? `${mapped.message} (${mapped.code})` : mapped.message);
      if (mapped.code === "auth/too-many-requests") {
        setResendCooldown(60);
      }
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaVerifierRef.current = null;
      }
    } finally {
      isSendingOtpRef.current = false;
      setIsLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await dispatchFirebaseOtp();
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || isLoading || isSendingOtpRef.current) return;
    setOtpInput("");
    await dispatchFirebaseOtp();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedOtp = otpInput.trim().replace(/\D/g, "");
    if (trimmedOtp.length !== 6) {
      setErrorMessage("Please enter the complete 6-digit SMS verification code.");
      return;
    }
    if (!confirmationResult) {
      setErrorMessage("OTP session expired or not initialized. Please request a new OTP.");
      setIsOtpStep(false);
      return;
    }

    try {
      setIsLoading(true);
      const userCredential = await confirmationResult.confirm(trimmedOtp);
      const idToken = await userCredential.user.getIdToken(true);
      await firebaseAuth(idToken);
      router.replace(redirectUrl);
    } catch (err: any) {
      console.error("[Astrologer Firebase Phone Auth] Verify failed:", {
        code: err?.code,
        message: err?.message,
        err,
      });
      const mapped = mapFirebasePhoneError(err);
      setErrorMessage(mapped.code && mapped.code !== "auth/unknown" ? `${mapped.message} (${mapped.code})` : mapped.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDF7] flex flex-col justify-center items-center px-6 py-12">
      <div id="astrologer-recaptcha-container" />
      <div className="w-full max-w-sm mx-auto flex flex-col items-center">
        {/* Logo & Header (LoginScreen.kt lines 68-105) */}
        <div className="w-[72px] h-[72px] relative mb-3">
          <img
            src="/astrologer/images/app_logo.png"
            alt="Astrowave Logo"
            className="w-full h-full rounded-2xl shadow-md object-cover"
          />
        </div>

        <span className="text-xs font-bold tracking-[0.2em] text-[#D97706] uppercase">
          ASTROWAVE
        </span>
        <span className="text-[11px] font-medium text-[#D97706]/80 mt-0.5">
          ఆస్ట్రోవేవ్
        </span>

        <h1 className="text-2xl font-bold text-[#18181B] mt-2">
          Astrologer Portal
        </h1>

        <p className="text-xs text-[#71717A] text-center mt-1 leading-relaxed max-w-[280px]">
          Sign in to manage your consultations, poojas, and earnings
        </p>

        {/* Error / Success Display */}
        {errorMessage && (
          <div className="w-full mt-6 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs text-center font-medium">
            {errorMessage}
          </div>
        )}
        {successMessage && !errorMessage && (
          <div className="w-full mt-6 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs text-center font-medium">
            {successMessage}
          </div>
        )}

        {/* Login Mode Switcher (LoginScreen.kt line 109) */}
        {!isOtpStep && (
          <div className="w-full mt-6 p-1 bg-[#FEF3C7]/60 rounded-xl flex items-center border border-[#FDE68A]">
            <button
              type="button"
              onClick={() => {
                setIsPhoneMode(true);
                setErrorMessage(null);
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all text-center cursor-pointer ${
                isPhoneMode
                  ? "bg-white text-[#18181B] shadow-2xs"
                  : "text-[#78350F] hover:text-[#18181B]"
              }`}
            >
              Mobile OTP
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPhoneMode(false);
                setErrorMessage(null);
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all text-center cursor-pointer ${
                !isPhoneMode
                  ? "bg-white text-[#18181B] shadow-2xs"
                  : "text-[#78350F] hover:text-[#18181B]"
              }`}
            >
              Password
            </button>
          </div>
        )}

        {/* Phone OTP Mode (LoginScreen.kt lines 167-199) */}
        {isPhoneMode ? (
          !isOtpStep ? (
            <form onSubmit={handleSendOtp} className="w-full mt-6 space-y-5">
              <div>
                <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                  Mobile Number
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3.5 text-sm font-semibold text-[#71717A]">
                    +91
                  </span>
                  <input
                    type="tel"
                    maxLength={10}
                    placeholder="10-digit number"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, ""))}
                    className="w-full h-12 pl-13 pr-4 rounded-xl border border-[#E4E4E7] bg-white text-sm text-[#18181B] placeholder-[#A1A1AA] focus:outline-none focus:border-[#F7C93E] focus:ring-1 focus:ring-[#F7C93E]"
                    required
                  />
                  <Phone className="w-4 h-4 text-[#A1A1AA] absolute right-3.5" />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 rounded-xl bg-[#FDE047] hover:bg-[#FACC15] text-[#1E1E1E] font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <span>Get OTP</span>
                )}
              </button>
            </form>
          ) : (
            /* OTP Verification Step (OtpScreen.kt) */
            <form onSubmit={handleVerifyOtp} className="w-full mt-6 space-y-5 text-center">
              <div className="text-3xl mb-1">📲</div>
              <h2 className="text-base font-bold text-[#18181B]">Enter 6-Digit Code</h2>
              <p className="text-xs text-[#71717A]">
                We have sent a verification code to +91 {phoneInput}
              </p>

              <div>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="• • • • • •"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                  className="w-full h-12 text-center tracking-[0.5em] text-lg font-bold rounded-xl border border-[#E4E4E7] bg-white text-[#18181B] focus:outline-none focus:border-[#F7C93E] focus:ring-1 focus:ring-[#F7C93E]"
                  autoFocus
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 rounded-xl bg-[#FDE047] hover:bg-[#FACC15] text-[#1E1E1E] font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <span>Verify & Sign In</span>
                )}
              </button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsOtpStep(false);
                    setConfirmationResult(null);
                    setOtpInput("");
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-[#78350F] hover:underline font-medium cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Change Mobile Number</span>
                </button>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0 || isLoading}
                  className="text-xs font-bold text-[#D97706] hover:underline disabled:text-[#A1A1AA] disabled:no-underline cursor-pointer"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
                </button>
              </div>
            </form>
          )
        ) : (
          /* Password Mode (LoginScreen.kt lines 201-242) */
          <form onSubmit={handlePasswordLogin} className="w-full mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Email Address or Phone
              </label>
              <input
                type="text"
                placeholder="Enter registered email or phone"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full h-12 px-4 rounded-xl border border-[#E4E4E7] bg-white text-sm text-[#18181B] placeholder-[#A1A1AA] focus:outline-none focus:border-[#F7C93E] focus:ring-1 focus:ring-[#F7C93E]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                Password
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-[#A1A1AA] absolute left-3.5" />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full h-12 pl-10 pr-10 rounded-xl border border-[#E4E4E7] bg-white text-sm text-[#18181B] placeholder-[#A1A1AA] focus:outline-none focus:border-[#F7C93E] focus:ring-1 focus:ring-[#F7C93E]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 text-[#A1A1AA] hover:text-[#18181B] p-1"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 rounded-xl bg-[#FDE047] hover:bg-[#FACC15] text-[#1E1E1E] font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <span>Sign In</span>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Apply for Verification Link (LoginScreen.kt lines 246-271) */}
        <div className="w-full mt-6 space-y-3 text-center">
          <Link
            href="/register"
            className="w-full block py-3.5 px-4 rounded-xl border border-[#D97706]/40 bg-[#FEF3C7]/30 hover:bg-[#FEF3C7]/60 transition-colors text-center text-xs"
          >
            <span className="text-[#71717A]">New Astrologer? </span>
            <span className="font-bold text-[#D97706]">Apply for Verification</span>
          </Link>
          <Link
            href="/privacy"
            className="inline-block text-xs font-semibold text-[#78350F] hover:text-[#B45309] underline"
          >
            Practitioner Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AstrologerLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FFFDF7] flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#D97706]" />
        </div>
      }
    >
      <AstrologerLoginScreenContent />
    </Suspense>
  );
}
