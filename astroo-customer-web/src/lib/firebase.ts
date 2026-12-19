import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  GoogleAuthProvider,
  RecaptchaVerifier,
  ConfirmationResult,
  Auth,
} from "firebase/auth";

// Public Firebase Web Client configuration for existing Blaze project (astrowave-ff7b5).
// Never store service account credentials or private keys in frontend code.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyACUQn_jUgOAT3TOPAEPO-DP1edzhiAlM4",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "astrowave-ff7b5.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "astrowave-ff7b5",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "astrowave-ff7b5.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "844336558857",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:844336558857:web:astrowave",
};

let app: FirebaseApp | undefined;
let auth: Auth | undefined;

if (typeof window !== "undefined" && firebaseConfig.apiKey) {
  try {
    app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
    auth.languageCode = "en";
    setPersistence(auth, browserLocalPersistence).catch((err) => {
      console.warn("[Firebase Auth] Failed to set browserLocalPersistence:", err);
    });
  } catch (err) {
    console.error("[Firebase Auth] Initialization failed:", err);
  }
}

export { app, auth, firebaseConfig };

/**
 * Formats an Indian mobile number to strict E.164 format (+91XXXXXXXXXX).
 */
export function formatIndianPhoneE164(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  const tenDigits = digits.length > 10 && digits.startsWith("91")
    ? digits.slice(2, 12)
    : digits.length > 10 && digits.startsWith("0")
    ? digits.slice(1, 11)
    : digits;

  if (tenDigits.length !== 10) {
    throw new Error("Please enter a valid 10-digit Indian mobile number.");
  }
  return `+91${tenDigits}`;
}

/**
 * Maps Firebase Auth error codes to clear, user-facing diagnostics.
 */
export function mapFirebasePhoneError(err: any): { code: string; message: string } {
  const code = String(err?.code || "");
  const rawMessage = String(err?.message || "");

  if (code === "auth/invalid-phone-number" || code === "auth/missing-phone-number") {
    return { code, message: "Invalid mobile number format. Enter a valid 10-digit Indian +91 number." };
  }
  if (code === "auth/quota-exceeded") {
    return { code, message: "Firebase SMS daily quota exceeded. Please try again later or upgrade your Firebase plan." };
  }
  if (code === "auth/billing-not-enabled") {
    return { code, message: "Firebase Phone Authentication requires Blaze billing to send real SMS messages." };
  }
  if (code === "auth/unauthorized-domain") {
    const host = typeof window !== "undefined" ? window.location.hostname : "this domain";
    return { code, message: `Domain (${host}) is not authorized in Firebase Authentication settings.` };
  }
  if (code === "auth/operation-not-allowed") {
    return { code, message: "Phone Sign-In or SMS region policy is not enabled in Firebase Authentication." };
  }
  if (code === "auth/captcha-check-failed" || code === "auth/invalid-app-credential" || code === "auth/missing-app-credential") {
    return { code, message: "reCAPTCHA security verification failed. Please reload the page and try again." };
  }
  if (code === "auth/too-many-requests") {
    return { code, message: "Too many OTP requests from this device or number. Please wait before retrying." };
  }
  if (code === "auth/invalid-verification-code") {
    return { code, message: "Incorrect 6-digit OTP code. Please check the SMS and try again." };
  }
  if (code === "auth/code-expired" || code === "auth/session-expired") {
    return { code, message: "This OTP has expired. Please tap Resend OTP for a new verification code." };
  }
  if (code === "auth/network-request-failed") {
    return { code, message: "Network error reaching Firebase. Check your internet connection and retry." };
  }
  if (code === "auth/invalid-api-key" || code === "auth/app-not-authorized") {
    return { code, message: `Firebase web client configuration error (${code}). Please contact support.` };
  }
  if (rawMessage.toLowerCase().includes("sms unable to be sent") || rawMessage.toLowerCase().includes("region")) {
    return { code: code || "auth/sms-region-blocked", message: "SMS delivery to this region is restricted in Firebase Authentication SMS Region Policy." };
  }

  return {
    code: code || "auth/unknown",
    message: rawMessage || "SMS verification failed. Please try again.",
  };
}

/**
 * Initialize and render invisible RecaptchaVerifier for Firebase Phone Auth.
 */
export async function setupAndRenderRecaptcha(
  containerId: string,
  onExpired?: () => void
): Promise<RecaptchaVerifier> {
  if (!auth) {
    throw new Error("Firebase Authentication is not initialized.");
  }
  const hostEl = typeof document !== "undefined" ? document.getElementById(containerId) : null;
  if (!hostEl) {
    throw new Error("reCAPTCHA container element missing from page.");
  }

  // Always mount into a brand-new child element so grecaptcha never collides
  // with a previously rendered widget ID in React/Next.js ("reCAPTCHA has already been rendered in this element").
  hostEl.innerHTML = "";
  const freshSlot = document.createElement("div");
  freshSlot.id = `${containerId}-slot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  hostEl.appendChild(freshSlot);

  const verifier = new RecaptchaVerifier(auth, freshSlot, {
    size: "invisible",
    callback: () => {
      // reCAPTCHA token resolved
    },
    "expired-callback": () => {
      onExpired?.();
    },
  });

  await verifier.render();
  return verifier;
}

/**
 * Send real SMS verification code via Firebase signInWithPhoneNumber().
 */
export async function sendPhoneOtpFirebaseWeb(
  phoneNumber: string,
  appVerifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  if (!auth) {
    throw new Error("Firebase Authentication is not initialized.");
  }
  const formattedPhone = formatIndianPhoneE164(phoneNumber);
  return await signInWithPhoneNumber(auth, formattedPhone, appVerifier);
}

/**
 * Sign in using Firebase Google popup provider.
 */
export async function signInWithGoogleFirebase() {
  if (!auth) {
    throw new Error("Firebase Auth is not initialized.");
  }
  const provider = new GoogleAuthProvider();
  provider.addScope("email");
  provider.addScope("profile");
  return await signInWithPopup(auth, provider);
}

/**
 * Sign out active Firebase session if initialized.
 */
export async function signOutFirebase(): Promise<void> {
  if (auth) {
    await signOut(auth).catch(() => {});
  }
}

export default app;
