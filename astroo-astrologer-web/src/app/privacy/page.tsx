"use client";

import React from "react";
import Link from "next/link";
import {
  ShieldCheck,
  ArrowLeft,
  Printer,
  Mic,
  Camera,
  Bell,
  Lock,
  FileText,
  CreditCard,
} from "lucide-react";

export default function AstrologerPrivacyPolicyPage() {
  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAF9] text-[#1C1917] py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Top Navigation Actions */}
        <div className="flex items-center justify-between gap-4 mb-6 print:hidden">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#78350F] hover:text-[#B45309] bg-[#FEF3C7] hover:bg-[#FDE68A] px-3.5 py-2 rounded-full transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Portal
          </Link>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#57534E] hover:text-[#1C1917] bg-white border border-[#E7E5E4] px-3.5 py-2 rounded-full shadow-xs hover:shadow transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
        </div>

        {/* Main Document Card */}
        <div className="bg-white rounded-3xl border border-[#E7E5E4] shadow-sm p-6 sm:p-10 space-y-8 print:border-none print:shadow-none print:p-0">
          {/* Compliance Badge */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D97706]" />
              Practitioner Portal • Google Play Data Safety &amp; KYC Compliant
            </span>
          </div>

          {/* Title & Metadata */}
          <div className="border-b border-[#F5F5F4] pb-6 space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#78350F] tracking-tight">
              AstroWave Practitioner Portal — Privacy Policy
            </h1>
            <p className="text-xs sm:text-sm text-[#78716C] font-medium">
              Effective Date: <span className="text-[#1C1917] font-semibold">December 15, 2026</span> | Last Updated:{" "}
              <span className="text-[#1C1917] font-semibold">December 15, 2026</span>
            </p>
          </div>

          {/* Intro & Scope */}
          <div className="space-y-4 text-sm text-[#44403C] leading-relaxed">
            <p>
              Welcome to the <strong>AstroWave Astrologer &amp; Practitioner Portal</strong> (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;), operated by{" "}
              <strong>Astrowave Spiritual Technologies Pvt. Ltd.</strong> This Privacy Policy governs how we collect, verify, process, store, and protect information from astrologers, palmists, numerologists, tarot readers, and Vedic practitioners using:
            </p>

            <ul className="space-y-2 pl-4 list-disc text-xs sm:text-sm text-[#57534E]">
              <li>
                <strong>AstroWave Practitioner Web Portal</strong> at{" "}
                <a
                  href="https://astrowave.it.com/astrologer"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#D97706] font-semibold hover:underline"
                >
                  astrowave.it.com/astrologer
                </a>
              </li>
              <li>
                <strong>AstroWave Astrologer Partner App</strong> (Android Application ID:{" "}
                <code className="text-[#B45309] bg-[#FEF3C7] px-1.5 py-0.5 rounded text-[11px] font-mono">
                  com.astro.astrologer
                </code>
                )
              </li>
              <li>
                Backend platform and API services at{" "}
                <a
                  href="https://astrowavebackend-production.up.railway.app"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#D97706] font-semibold hover:underline"
                >
                  astrowavebackend-production.up.railway.app
                </a>
              </li>
            </ul>
          </div>

          {/* Section 1: Information We Collect from Practitioners */}
          <section className="space-y-4 pt-2">
            <h2 className="text-lg font-bold text-[#1C1917] flex items-center gap-2">
              <span className="text-[#D97706]">1.</span> Information We Collect from Astrologers
            </h2>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#78350F] uppercase tracking-wider">
                A. Onboarding, Identity &amp; KYC Verification Data
              </h3>
              <ul className="space-y-2.5 pl-4 list-disc text-sm text-[#57534E]">
                <li>
                  <strong>Identity &amp; Contact Details:</strong> Full legal name, display name, verified mobile number, email address, city/location, languages spoken, consultation bio, profile photograph, and years of astrological experience.
                </li>
                <li>
                  <strong>Government KYC Documents:</strong> Aadhaar card number/scan, PAN card number/scan, educational or Gurukul certifications, and labelled supporting documents submitted strictly for practitioner verification and regulatory compliance.
                </li>
                <li>
                  <strong>Financial &amp; Payout Details:</strong> Bank account holder name, account number, IFSC code, bank name, branch details, and ledger payout history used strictly to settle practitioner earnings and tax compliance.
                </li>
              </ul>
            </div>

            <div className="space-y-3 pt-2">
              <h3 className="text-sm font-bold text-[#78350F] uppercase tracking-wider">
                B. Consultation &amp; Operational Telemetry
              </h3>
              <ul className="space-y-2.5 pl-4 list-disc text-sm text-[#57534E]">
                <li>
                  <strong>Live Session Activity:</strong> Availability status (Online / Offline / Busy), channel toggles (Chat / Call), consultation timestamps, session durations, chat transcripts, palm/chart images exchanged during consultations, and per-minute earnings records.
                </li>
                <li>
                  <strong>Device &amp; Diagnostic Identifiers:</strong> Browser/device metadata, IP addresses, session tokens, and Firebase Cloud Messaging (FCM) notification tokens used solely to dispatch real-time consultation requests, return-call queues, and payout alerts.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 2: Media, Camera & Microphone Permissions */}
          <section className="space-y-4 pt-2">
            <h2 className="text-lg font-bold text-[#1C1917] flex items-center gap-2">
              <span className="text-[#D97706]">2.</span> Camera, Microphone &amp; Notification Permissions
            </h2>
            <p className="text-sm text-[#44403C] leading-relaxed">
              The Practitioner Portal and Partner App request permissions strictly for live consultation delivery:
            </p>

            <div className="rounded-2xl border border-[#E0E7FF] bg-[#F5F7FF] p-5 sm:p-6 space-y-4 text-xs sm:text-sm text-[#3730A3]">
              <div className="flex items-start gap-3">
                <Mic className="w-5 h-5 text-[#4F46E5] flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#1E1B4B]">Microphone (RECORD_AUDIO):</strong> Used solely during active voice and video consultations via encrypted WebRTC connections. Audio is never captured in the background outside an active call.
                </div>
              </div>

              <div className="flex items-start gap-3 pt-2 border-t border-[#E0E7FF]/80">
                <Camera className="w-5 h-5 text-[#4F46E5] flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#1E1B4B]">Camera (CAMERA):</strong> Used solely during practitioner-accepted video consultations, profile photo capture, KYC verification uploads, or attaching astrological chart/remedy photos inside live chat.
                </div>
              </div>

              <div className="flex items-start gap-3 pt-2 border-t border-[#E0E7FF]/80">
                <Bell className="w-5 h-5 text-[#4F46E5] flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#1E1B4B]">Notifications (POST_NOTIFICATIONS):</strong> Used to alert you of incoming chat, voice, and video requests, queued seekers awaiting return calls, and admin verification or payout updates.
                </div>
              </div>
            </div>
          </section>

          {/* Section 3: Confidentiality of Customer / Seeker Data */}
          <section className="space-y-3 pt-2">
            <h2 className="text-lg font-bold text-[#1C1917] flex items-center gap-2">
              <span className="text-[#D97706]">3.</span> Practitioner Confidentiality Obligations
            </h2>
            <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-5 space-y-2 text-sm text-[#78350F]">
              <p className="flex items-center gap-2 font-bold">
                <Lock className="w-4 h-4 text-[#D97706]" />
                <span>Strict Protection of Seeker Birth &amp; Personal Information</span>
              </p>
              <p className="leading-relaxed">
                Astrologers receive access to seeker names, dates/times/places of birth, Kundli charts, palm photos, and private questions solely to conduct in-app consultations. Practitioners must never record, screenshot, export, redistribute, or request personal phone numbers/external social contacts (WhatsApp, Telegram, Instagram) or off-platform payments from AstroWave seekers. This confidentiality obligation survives termination of onboarding.
              </p>
            </div>
          </section>

          {/* Section 4: How We Use & Share Practitioner Data */}
          <section className="space-y-3 pt-2">
            <h2 className="text-lg font-bold text-[#1C1917] flex items-center gap-2">
              <span className="text-[#D97706]">4.</span> Data Usage, Verification &amp; Third-Party Services
            </h2>
            <p className="text-sm text-[#44403C] leading-relaxed">
              We never sell practitioner or seeker data. Information is used strictly to:
            </p>
            <ul className="space-y-2 pl-4 list-disc text-sm text-[#57534E]">
              <li>Verify your identity, Aadhaar/PAN, and Vedic credentials prior to profile activation.</li>
              <li>Display approved practitioner profiles, specializations, ratings, and live availability to seekers.</li>
              <li>Route encrypted real-time consultations, calculate net practitioner revenue share, and process bank payouts.</li>
              <li>Operate core infrastructure via vetted providers: Railway (managed PostgreSQL &amp; application hosting), Google Firebase (OTP/Auth &amp; FCM alerts), Razorpay (financial settlement), and WebRTC STUN/TURN media relays.</li>
            </ul>
          </section>

          {/* Section 5: Security & Retention */}
          <section className="space-y-3 pt-2">
            <h2 className="text-lg font-bold text-[#1C1917] flex items-center gap-2">
              <span className="text-[#D97706]">5.</span> Data Security, Retention &amp; Account Deletion
            </h2>
            <ul className="space-y-2 pl-4 list-disc text-sm text-[#57534E]">
              <li>
                <strong>Encryption:</strong> All traffic between browser/app clients and AstroWave servers uses TLS 1.3 / HTTPS, and sensitive KYC/bank records are protected with role-based access control and encryption at rest.
              </li>
              <li>
                <strong>Retention &amp; Deletion:</strong> Financial/payout ledger records are retained as required by applicable accounting and tax laws. You may request profile deactivation or deletion of non-statutory personal data at any time by contacting{" "}
                <a href="mailto:astrowave.official999@gmail.com" className="text-[#D97706] font-semibold hover:underline">
                  astrowave.official999@gmail.com
                </a>
                . Requests are processed within 30 days.
              </li>
            </ul>
          </section>

          {/* Section 6: Contact & Grievance Officer */}
          <section className="space-y-4 pt-2 border-t border-[#F5F5F4]">
            <h2 className="text-lg font-bold text-[#1C1917] flex items-center gap-2">
              <span className="text-[#D97706]">6.</span> Contact Us &amp; Grievance Officer
            </h2>
            <p className="text-sm text-[#44403C] leading-relaxed">
              For privacy questions, KYC/payout data updates, or account deletion requests on the AstroWave Practitioner Portal, please contact:
            </p>

            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-4 sm:p-5 text-xs sm:text-sm text-[#78350F] space-y-2">
              <p className="font-bold text-sm sm:text-base text-[#92400E]">
                Astrowave Spiritual Technologies Pvt. Ltd.
              </p>
              <p>
                <strong>Attention:</strong> Practitioner Compliance &amp; Data Protection Officer
              </p>
              <p>
                <strong>Email:</strong>{" "}
                <a href="mailto:astrowave.official999@gmail.com" className="font-semibold underline">
                  astrowave.official999@gmail.com
                </a>
              </p>
              <p>
                <strong>Practitioner Portal:</strong>{" "}
                <a
                  href="https://astrowave.it.com/astrologer"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline"
                >
                  https://astrowave.it.com/astrologer
                </a>
              </p>
            </div>
          </section>
        </div>

        {/* Footer note */}
        <p className="text-center text-xs text-[#A8A29E] mt-6 print:hidden">
          &copy; {new Date().getFullYear()} Astrowave Spiritual Technologies Pvt. Ltd. All rights reserved.
        </p>
      </div>
    </div>
  );
}
