"use client";

import React, { useEffect, useState } from "react";
import { RechargePackageOption, walletService } from "@/services/wallet";
import { consultationsService } from "@/services/consultations";
import { openRazorpayStandardCheckout } from "@/lib/razorpay";
import { computeWalletRechargeGst } from "@/lib/gst";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, X } from "lucide-react";

const FALLBACK_PACKAGES: RechargePackageOption[] = [100, 200, 300, 500, 1000].map((amt) => {
  const b = computeWalletRechargeGst(amt);
  return {
    id: `pack_${amt}`,
    label: `₹${amt.toLocaleString("en-IN")}`,
    baseAmount: b.baseAmount,
    gstRatePercent: 18,
    gstAmount: b.gstAmount,
    totalAmount: b.totalAmount,
    popular: amt === 500,
  };
});

export function formatCountdownMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

interface InSessionRechargePanelProps {
  consultationId: string;
  variant: "call" | "chat";
  ratePerMinute: number;
  walletBalance: number | null;
  remainingSeconds: number;
  graceSecondsRemaining?: number | null;
  isMandatoryGrace?: boolean;
  user?: {
    id?: string | null;
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
  } | null;
  packages?: RechargePackageOption[];
  onClose?: () => void;
  onSuccess: (payload: {
    newBalance: number;
    creditedAmount: number;
    remainingSeconds: number;
  }) => void;
  onNavigateWallet?: () => void;
}

export default function InSessionRechargePanel({
  consultationId,
  variant,
  ratePerMinute,
  walletBalance,
  remainingSeconds,
  graceSecondsRemaining,
  isMandatoryGrace = false,
  user,
  packages: propPackages,
  onClose,
  onSuccess,
  onNavigateWallet,
}: InSessionRechargePanelProps) {
  const [packages, setPackages] = useState<RechargePackageOption[]>(
    propPackages && propPackages.length > 0 ? propPackages : FALLBACK_PACKAGES
  );
  const [selectedId, setSelectedId] = useState<string>("pack_100");
  const [isPaying, setIsPaying] = useState(false);
  const [isRechecking, setIsRechecking] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (propPackages && propPackages.length > 0) {
      setPackages(propPackages);
      return;
    }
    walletService
      .getPackages()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setPackages(list);
        }
      })
      .catch(() => {});
  }, [propPackages]);

  const selectedPkg =
    packages.find((p) => p.id === selectedId) || packages[0] || FALLBACK_PACKAGES[0];

  const handleClose = async () => {
    if (!isMandatoryGrace) {
      await consultationsService.resumeFromRecharge(consultationId).catch(() => {});
    }
    onClose?.();
  };

  const handleProceedToPay = async () => {
    if (!consultationId || !selectedPkg) return;
    setErrorMsg(null);
    setPendingMessage(null);
    setSuccessMsg(null);
    setIsPaying(true);

    try {
      // Pause active session billing immediately so customer is never billed during Razorpay modal
      await consultationsService.pauseForRecharge(consultationId).catch(() => {});

      await openRazorpayStandardCheckout({
        amount: Math.round(selectedPkg.baseAmount * 100),
        packageId: selectedPkg.id,
        consultationId,
        currency: "INR",
        name: "Astrowave",
        description: `In-${variant} Recharge ₹${selectedPkg.baseAmount.toFixed(0)} + 18% GST ₹${selectedPkg.gstAmount.toFixed(2)}`,
        prefill: {
          name: user?.fullName || "Seeker",
          email: user?.email || "",
          contact: user?.phone || "",
        },
        notes: {
          userId: user?.id || "",
          purpose: "wallet_recharge",
          package_id: selectedPkg.id,
          consultation_id: consultationId,
        },
        themeColor: "#F7C93E",
        onOrderCreated: (orderId) => {
          setPendingOrderId(orderId);
        },
        onSuccess: async (resData) => {
          const credited = Number(resData.wallet_credited ?? selectedPkg.baseAmount);
          const nextBalance =
            typeof resData.wallet_balance === "number"
              ? resData.wallet_balance
              : (walletBalance ?? 0) + credited;
          const nextRemaining = Math.max(
            0,
            Math.floor((nextBalance / Math.max(1, ratePerMinute)) * 60)
          );

          await consultationsService.resumeFromRecharge(consultationId).catch(() => {});
          setIsPaying(false);
          setPendingOrderId(null);
          setPendingMessage(null);
          setSuccessMsg(
            `₹${credited.toFixed(0)} added! Balance ₹${nextBalance.toFixed(2)} (~${formatCountdownMmSs(nextRemaining)})`
          );
          onSuccess({
            newBalance: nextBalance,
            creditedAmount: credited,
            remainingSeconds: nextRemaining,
          });
        },
        onPending: (info) => {
          setIsPaying(false);
          setPendingOrderId(info.orderId);
          setPendingMessage(info.message);
        },
        onError: (msg) => {
          setIsPaying(false);
          setErrorMsg(msg);
        },
        onDismiss: async () => {
          setIsPaying(false);
          if (!isMandatoryGrace) {
            await consultationsService.resumeFromRecharge(consultationId).catch(() => {});
          }
        },
      });
    } catch (err: any) {
      setIsPaying(false);
      setErrorMsg(err?.message || "Unable to open Razorpay payment screen. Please retry.");
    }
  };

  const handleRecheckPending = async () => {
    if (!pendingOrderId) return;
    setIsRechecking(true);
    setErrorMsg(null);
    try {
      const rec = await walletService.reconcilePayment(pendingOrderId);
      if (rec?.settled) {
        const credited = Number(rec.walletCreditedAmount ?? rec.wallet_credited_amount ?? selectedPkg.baseAmount);
        const nextBalance = Number(rec.walletBalance ?? rec.wallet_balance ?? (walletBalance ?? 0) + credited);
        const nextRemaining = Math.max(0, Math.floor((nextBalance / Math.max(1, ratePerMinute)) * 60));
        await consultationsService.resumeFromRecharge(consultationId).catch(() => {});
        setPendingOrderId(null);
        setPendingMessage(null);
        setSuccessMsg(`Payment confirmed! ₹${credited.toFixed(0)} credited to your wallet.`);
        onSuccess({
          newBalance: nextBalance,
          creditedAmount: credited,
          remainingSeconds: nextRemaining,
        });
      } else if (rec?.refunded) {
        setPendingOrderId(null);
        setPendingMessage(null);
        setErrorMsg("Payment failed at bank and an automatic refund has been issued.");
      } else {
        setPendingMessage(
          rec?.message || "Still awaiting bank confirmation. Wait a few seconds and tap Recheck Payment."
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not verify payment status yet.");
    } finally {
      setIsRechecking(false);
    }
  };

  return (
    <div className="w-full rounded-2xl bg-[#1C1C22]/95 backdrop-blur-md border border-white/15 p-4 text-white shadow-2xl space-y-3">
      {/* Header matching WhatsApp Video UI */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
            {variant === "call"
              ? "Recharge to keep the call going!"
              : "Recharge to keep the chat going!"}
          </h3>
          <p className="text-[11px] text-zinc-300 mt-0.5">
            Balance: <strong className="text-white">₹{Number(walletBalance ?? 0).toFixed(2)}</strong>
            {" • "}
            {typeof graceSecondsRemaining === "number" && graceSecondsRemaining > 0 && isMandatoryGrace ? (
              <span className="text-amber-300 font-bold">
                Grace pause: {formatCountdownMmSs(graceSecondsRemaining)}
              </span>
            ) : (
              <span>
                Time left: <strong className="text-emerald-400">{formatCountdownMmSs(remainingSeconds)}</strong>
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close recharge panel"
          className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Feedback Banners */}
      {successMsg && (
        <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {pendingMessage && (
        <div className="rounded-xl bg-amber-500/20 border border-amber-400/40 px-3 py-2 text-xs text-amber-100 space-y-2">
          <div className="flex items-start gap-2">
            <Loader2 className="w-4 h-4 text-amber-300 animate-spin shrink-0 mt-0.5" />
            <span>{pendingMessage}</span>
          </div>
          {pendingOrderId && (
            <button
              type="button"
              onClick={handleRecheckPending}
              disabled={isRechecking}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer disabled:opacity-60"
            >
              {isRechecking ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
              Recheck Payment
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-rose-500/20 border border-rose-400/40 px-3 py-2 text-xs text-rose-100 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          {pendingOrderId && (
            <button
              type="button"
              onClick={handleRecheckPending}
              disabled={isRechecking}
              className="px-2 py-1 rounded bg-white/15 text-[10px] font-bold shrink-0 cursor-pointer"
            >
              Recheck
            </button>
          )}
        </div>
      )}

      {/* Package Grid matching Video Tiles */}
      <div className="grid grid-cols-3 gap-2">
        {packages.map((pkg) => {
          const isSelected = pkg.id === selectedPkg.id;
          return (
            <button
              key={pkg.id}
              type="button"
              onClick={() => setSelectedId(pkg.id)}
              className={`relative rounded-xl py-2.5 px-2 text-center border transition-all cursor-pointer ${
                isSelected
                  ? "bg-[#F7C93E]/15 border-[#F7C93E] shadow-[0_0_12px_rgba(247,201,62,0.2)]"
                  : "bg-[#26262E] border-white/10 hover:border-white/25"
              }`}
            >
              {pkg.popular && (
                <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full bg-[#F7C93E] text-slate-950 text-[9px] font-extrabold whitespace-nowrap">
                  Most Popular
                </span>
              )}
              <div className="text-sm font-extrabold text-white">{pkg.label}</div>
              <div className="text-[10px] text-emerald-400 font-semibold mt-0.5">
                +{Math.max(1, Math.floor(pkg.baseAmount / Math.max(1, ratePerMinute)))} min
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected GST Transparency Note */}
      <div className="flex items-center justify-between text-[11px] text-zinc-300 px-0.5">
        <span>
          Credit: <strong className="text-white">₹{selectedPkg.baseAmount.toFixed(0)}</strong> + 18% GST ₹
          {selectedPkg.gstAmount.toFixed(2)}
        </span>
        <span className="font-bold text-white">Pay ₹{selectedPkg.totalAmount.toFixed(2)}</span>
      </div>

      {/* Prominent Green CTA matching Video */}
      <button
        type="button"
        onClick={handleProceedToPay}
        disabled={isPaying}
        className="w-full py-3 rounded-xl bg-[#10B981] hover:bg-[#059669] active:scale-[0.99] text-white font-bold text-sm transition-all shadow-lg shadow-emerald-900/30 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
      >
        {isPaying ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Processing Recharge...</span>
          </>
        ) : (
          <span>Proceed to Pay ₹{selectedPkg.totalAmount.toFixed(0)}</span>
        )}
      </button>

      {/* Secondary Link matching Video */}
      {onNavigateWallet && (
        <div className="text-center pt-0.5">
          <button
            type="button"
            onClick={onNavigateWallet}
            className="text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            More recharge options →
          </button>
        </div>
      )}
    </div>
  );
}
