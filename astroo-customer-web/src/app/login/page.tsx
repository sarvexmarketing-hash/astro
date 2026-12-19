'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import {
  setupAndRenderRecaptcha,
  sendPhoneOtpFirebaseWeb,
  formatIndianPhoneE164,
  mapFirebasePhoneError,
} from '../../lib/firebase';
import { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import {
  Sparkles,
  Phone,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';

function GoogleIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

const GOOGLE_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
  '802385001901-6gksjs13opqpggp13841rqe33340psp2.apps.googleusercontent.com';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/';
  const { login, googleAuth, firebaseAuth } = useAuth();

  // Mode: Phone OTP primary with Email & Google options alongside
  const [authMode, setAuthMode] = useState<'phone' | 'email'>('phone');

  // Phone & OTP states
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Email / Password states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Loading & Error states
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Recaptcha verifier ref, duplicate-send guard & GIS token client ref
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const isSendingOtpRef = useRef<boolean>(false);
  const tokenClientRef = useRef<any>(null);
  const [gisLoaded, setGisLoaded] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  // Ensure GIS script is loaded
  const loadGisScript = (): Promise<any> => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined') return resolve(null);
      const gAccounts = (window as any).google?.accounts;
      if (gAccounts) return resolve(gAccounts);

      const existing = document.getElementById('google-gsi-client');
      if (existing) {
        if ((window as any).google?.accounts) {
          return resolve((window as any).google.accounts);
        }
        let done = false;
        const timer = setTimeout(() => {
          if (!done) {
            done = true;
            resolve((window as any).google?.accounts || null);
          }
        }, 2000);

        existing.addEventListener('load', () => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve((window as any).google?.accounts || null);
          }
        });
        existing.addEventListener('error', () => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(null);
          }
        });
        return;
      }

      const script = document.createElement('script');
      script.id = 'google-gsi-client';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;

      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve((window as any).google?.accounts || null);
        }
      }, 3000);

      script.onload = () => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve((window as any).google?.accounts || null);
        }
      };
      script.onerror = () => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(null);
        }
      };
      document.body.appendChild(script);
    });
  };

  // Pre-initialize Google Identity Services on page mount so popup is never blocked
  useEffect(() => {
    loadGisScript().then((gAccounts) => {
      if (gAccounts?.oauth2) {
        tokenClientRef.current = gAccounts.oauth2.initTokenClient({
          client_id: GOOGLE_CLIENT_ID,
          scope: 'email profile openid',
          callback: async (tokenRes: any) => {
            setIsGoogleLoading(false);
            if (tokenRes?.access_token) {
              try {
                await googleAuth(tokenRes.access_token);
                setSuccessMessage('Successfully signed in with Google!');
                setTimeout(() => router.push(redirectUrl), 500);
              } catch (err: any) {
                setError(err.message || 'Google authentication failed on server.');
              }
            } else if (tokenRes?.error && tokenRes.error !== 'popup_closed_by_user') {
              setError(tokenRes.error_description || 'Google sign-in error: ' + tokenRes.error);
            }
          },
          error_callback: (err: any) => {
            console.warn('GIS error_callback:', err);
            setIsGoogleLoading(false);
            setError(
              'Google Sign-In popup was blocked by browser. Please allow popups or use Email & Password.'
            );
          },
        });
        setGisLoaded(true);
      }
    });

    return () => {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch { }
      }
    };
  }, [redirectUrl]);

  // ── Handle Sign In with Google ────────────────────────────────────
  const handleGoogleSignIn = () => {
    setError(null);
    setIsGoogleLoading(true);

    // If pre-initialized, fire synchronously within user click event to bypass browser popup blockers
    if (tokenClientRef.current) {
      try {
        tokenClientRef.current.requestAccessToken({ prompt: 'select_account' });
        return;
      } catch (err: any) {
        console.warn('TokenClient request error:', err);
      }
    }

    // Fallback if user clicked before script finished loading
    loadGisScript()
      .then((gAccounts) => {
        if (gAccounts?.oauth2) {
          const client = gAccounts.oauth2.initTokenClient({
            client_id: GOOGLE_CLIENT_ID,
            scope: 'email profile openid',
            callback: async (tokenRes: any) => {
              setIsGoogleLoading(false);
              if (tokenRes?.access_token) {
                try {
                  await googleAuth(tokenRes.access_token);
                  setSuccessMessage('Successfully signed in with Google!');
                  setTimeout(() => router.push(redirectUrl), 500);
                } catch (err: any) {
                  setError(err.message || 'Google authentication failed on server.');
                }
              }
            },
            error_callback: () => {
              setIsGoogleLoading(false);
              setError('Popup was blocked by the browser. Please allow popups for this site.');
            },
          });
          tokenClientRef.current = client;
          client.requestAccessToken({ prompt: 'select_account' });
        } else {
          setIsGoogleLoading(false);
          setError('Google Sign-In is initializing. Please try again in a moment or use Email & Password.');
        }
      })
      .catch(() => {
        setIsGoogleLoading(false);
        setError('Could not connect to Google Sign-In.');
      });
  };

  // ── Handle Firebase Phone OTP Sending (Real SMS via signInWithPhoneNumber) ──
  const dispatchFirebaseOtp = async () => {
    if (isSendingOtpRef.current) return;
    setError(null);
    setSuccessMessage(null);

    let formattedPhone = '';
    try {
      formattedPhone = formatIndianPhoneE164(phone);
    } catch (fmtErr: any) {
      setError(fmtErr.message || 'Please enter a valid 10-digit Indian mobile number.');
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

      const verifier = await setupAndRenderRecaptcha('recaptcha-container', () => {
        setError('reCAPTCHA verification expired. Please try sending the OTP again.');
      });
      recaptchaVerifierRef.current = verifier;

      const confirmation = await sendPhoneOtpFirebaseWeb(formattedPhone, verifier);
      setConfirmationResult(confirmation);
      setIsOtpSent(true);
      setResendCooldown(60);
      setSuccessMessage(`OTP sent successfully to ${formattedPhone}`);
    } catch (firebaseErr: any) {
      console.error('[Firebase Phone Auth] SMS send failed:', {
        code: firebaseErr?.code,
        message: firebaseErr?.message,
        err: firebaseErr,
      });
      const mapped = mapFirebasePhoneError(firebaseErr);
      setError(mapped.code && mapped.code !== 'auth/unknown' ? `${mapped.message} (${mapped.code})` : mapped.message);
      if (mapped.code === 'auth/too-many-requests') {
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
    setOtpCode('');
    await dispatchFirebaseOtp();
  };

  // ── Handle Verify Phone OTP via confirmationResult.confirm(otp) ─────────────
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const trimmedOtp = otpCode.trim().replace(/\D/g, '');
    if (trimmedOtp.length !== 6) {
      setError('Please enter the complete 6-digit SMS verification code.');
      return;
    }
    if (!confirmationResult) {
      setError('OTP session not found or expired. Please request a new verification code.');
      setIsOtpSent(false);
      return;
    }

    try {
      setIsLoading(true);
      const userCredential = await confirmationResult.confirm(trimmedOtp);
      const idToken = await userCredential.user.getIdToken(true);
      await firebaseAuth(idToken);

      setSuccessMessage('Phone verified successfully! Redirecting...');
      setTimeout(() => {
        router.push(redirectUrl);
      }, 400);
    } catch (verifyErr: any) {
      console.error('[Firebase Phone Auth] OTP verify failed:', {
        code: verifyErr?.code,
        message: verifyErr?.message,
        err: verifyErr,
      });
      const mapped = mapFirebasePhoneError(verifyErr);
      setError(mapped.code && mapped.code !== 'auth/unknown' ? `${mapped.message} (${mapped.code})` : mapped.message);
    } finally {
      setIsLoading(false);
    }
  };

  // ── Handle Email / Password Login ───────────────────────────────────
  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Please enter your email address');
      return;
    }
    if (!password) {
      setError('Please enter your password');
      return;
    }

    try {
      setIsLoading(true);
      await login({
        email: email.trim(),
        password,
      });

      setSuccessMessage('Logged in successfully!');
      setTimeout(() => {
        router.push(redirectUrl);
      }, 400);
    } catch (err: any) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-10 bg-white">
      {/* Invisible reCAPTCHA container for Firebase Phone Auth */}
      <div id="recaptcha-container"></div>

      <div className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 space-y-5 border border-[#FDE68A] shadow-xl relative animate-in fade-in duration-200">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl overflow-hidden shadow-xs border border-amber-300 bg-[#FFE814]">
            <img
              src="/images/app_logo.png"
              alt="Astrowave Logo"
              className="w-full h-full object-cover scale-110"
            />
          </div>
          <h2 className="text-2xl font-black text-[#18181B] tracking-tight">
            Welcome to Astrowave
          </h2>
          <p className="text-xs text-[#71717A]">
            Log in to consult live with verified Vedic astrologers
          </p>
        </div>

        {/* Status Alerts */}
        {error && (
          <div className="p-3.5 rounded-2xl bg-[#FEE2E2] border border-red-300 text-[#991B1B] text-xs flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && !error && (
          <div className="p-3.5 rounded-2xl bg-[#DCFCE7] border border-green-300 text-[#166534] text-xs flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* ── GOOGLE SIGN-IN BUTTON ── */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isGoogleLoading || isLoading}
            className="w-full py-3.5 px-4 rounded-2xl border-2 border-zinc-200 hover:border-[#F7C93E] bg-white hover:bg-[#FFFBEB] text-[#18181B] font-bold text-xs sm:text-sm shadow-xs hover:shadow-md transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50"
          >
            {isGoogleLoading ? (
              <Loader2 className="h-5 w-5 animate-spin text-[#D97706]" />
            ) : (
              <GoogleIcon className="h-5 w-5" />
            )}
            <span>Continue with Google</span>
          </button>
        </div>

        {/* Divider */}
        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-[#FDE68A]/60"></div>
          <span className="flex-shrink mx-3 text-[11px] font-bold text-[#A1A1AA] uppercase tracking-wider">
            Or continue with
          </span>
          <div className="flex-grow border-t border-[#FDE68A]/60"></div>
        </div>

        {/* Auth Mode Toggle (Phone OTP vs Email) */}
        <div className="flex rounded-xl bg-[#FEF3C7]/60 p-1 border border-[#FDE68A]">
          <button
            type="button"
            onClick={() => {
              setAuthMode('phone');
              setError(null);
            }}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${authMode === 'phone'
              ? 'bg-white text-[#78350F] shadow-xs'
              : 'text-[#71717A] hover:text-[#18181B]'
              }`}
          >
            <Phone className="h-3.5 w-3.5 text-[#D97706]" />
            <span>Phone OTP (Firebase)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('email');
              setError(null);
            }}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${authMode === 'email'
              ? 'bg-white text-[#78350F] shadow-xs'
              : 'text-[#71717A] hover:text-[#18181B]'
              }`}
          >
            <Mail className="h-3.5 w-3.5 text-[#D97706]" />
            <span>Email & Password</span>
          </button>
        </div>

        {/* ── FIREBASE PHONE OTP AUTH ── */}
        {authMode === 'phone' && (
          <div className="space-y-4">
            {!isOtpSent ? (
              <form onSubmit={handleSendOtp} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#18181B] mb-1.5">
                    Mobile Phone Number
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2.5 text-xs font-bold text-[#71717A]">
                      +91
                    </span>
                    <input
                      type="tel"
                      placeholder="9876543210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      maxLength={10}
                      className="w-full pl-12 pr-4 py-2.5 rounded-2xl bg-white border border-[#FDE68A] text-[#18181B] placeholder-[#A1A1AA] text-sm focus:outline-none focus:border-[#F7C93E] focus:ring-2 focus:ring-[#FEF08A] transition-all"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3.5 rounded-full bg-[#FEF08A] hover:bg-[#FACC15] text-[#78350F] border border-[#F7C93E] font-bold text-xs sm:text-sm shadow-xs hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>Send Verification Code</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-[#18181B]">
                      Enter 6-Digit OTP
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsOtpSent(false);
                        setConfirmationResult(null);
                        setOtpCode('');
                        setError(null);
                        setSuccessMessage(null);
                      }}
                      className="text-[11px] font-bold text-[#D97706] hover:underline cursor-pointer"
                    >
                      Change Number
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="• • • • • •"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    maxLength={6}
                    className="w-full px-4 py-2.5 rounded-2xl bg-white border border-[#FDE68A] text-[#18181B] placeholder-[#A1A1AA] text-center tracking-widest text-lg font-bold focus:outline-none focus:border-[#F7C93E] focus:ring-2 focus:ring-[#FEF08A]"
                    required
                    autoFocus
                  />
                  <div className="flex items-center justify-between mt-1.5 px-1">
                    <p className="text-[10px] text-[#71717A]">
                      Sent to +91 {phone.replace(/\D/g, '').slice(-10)} via Firebase SMS
                    </p>
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      disabled={resendCooldown > 0 || isLoading}
                      className="text-[11px] font-bold text-[#D97706] hover:underline disabled:text-[#A1A1AA] disabled:no-underline cursor-pointer"
                    >
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs sm:text-sm shadow-xs hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-white" />
                  ) : (
                    <span>Verify & Continue</span>
                  )}
                </button>
              </form>
            )}
          </div>
        )}

        {/* ── EMAIL & PASSWORD AUTH ── */}
        {authMode === 'email' && (
          <form onSubmit={handleEmailPasswordSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-[#18181B] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl bg-white border border-[#FDE68A] text-[#18181B] placeholder-[#A1A1AA] text-sm focus:outline-none focus:border-[#F7C93E] focus:ring-2 focus:ring-[#FEF08A]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181B] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-4 pr-10 py-2.5 rounded-2xl bg-white border border-[#FDE68A] text-[#18181B] placeholder-[#A1A1AA] text-sm focus:outline-none focus:border-[#F7C93E] focus:ring-2 focus:ring-[#FEF08A]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-2.5 text-[#71717A] hover:text-[#18181B] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 rounded-full bg-[#FEF08A] hover:bg-[#FACC15] text-[#78350F] border border-[#F7C93E] font-bold text-xs sm:text-sm shadow-xs hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#78350F]" />
              ) : (
                <span>Log In with Password</span>
              )}
            </button>
          </form>
        )}

        {/* Security Trust Badge */}
        <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] text-[#71717A]">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>Secured by Firebase & Google Identity</span>
        </div>

        {/* Footer Link */}
        <div className="pt-3 border-t border-[#FDE68A]/60 text-center text-xs text-[#71717A]">
          <span>Don&apos;t have an account? </span>
          <Link
            href={`/register?redirect=${encodeURIComponent(redirectUrl)}`}
            className="text-[#D97706] font-bold hover:underline"
          >
            Create Account
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[80vh] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
