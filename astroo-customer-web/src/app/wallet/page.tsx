"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import { RechargePackageOption, walletService } from "../../services/wallet";
import { Wallet, Transaction } from "../../lib/types";
import { openRazorpayStandardCheckout } from "../../lib/razorpay";
import { computeWalletRechargeGst } from "../../lib/gst";
import {
  ArrowLeft,
  Info,
  CheckCircle,
  AlertCircle,
  Shield,
  Loader2,
  MessageCircle,
  Receipt,
  Sparkles,
  X,
} from "lucide-react";

const DEFAULT_RECHARGE_PACKAGES: RechargePackageOption[] = [100, 200, 300, 500, 1000].map(
  (amt) => {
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
  }
);

function WalletPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const isFromChat = Boolean(returnTo && returnTo.startsWith("/chat"));

  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const { walletBalance: socketBalance } = useSocket();

  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [packages, setPackages] = useState<RechargePackageOption[]>(DEFAULT_RECHARGE_PACKAGES);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedPackageId, setSelectedPackageId] = useState<string>("pack_500");
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [latestReceipt, setLatestReceipt] = useState<any | null>(null);
  const [receiptModal, setReceiptModal] = useState<any | null>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      const target = returnTo ? `/wallet?returnTo=${encodeURIComponent(returnTo)}` : "/wallet";
      router.push(`/login?redirect=${encodeURIComponent(target)}`);
    }
  }, [authLoading, isAuthenticated, returnTo, router]);

  const loadWalletData = async () => {
    try {
      setIsLoading(true);
      const [walletData, txList, serverPacks] = await Promise.all([
        walletService.getWallet(),
        walletService.getTransactions(50, 0),
        walletService.getPackages().catch(() => []),
      ]);
      setWallet(walletData);
      setTransactions(txList);
      if (Array.isArray(serverPacks) && serverPacks.length > 0) {
        setPackages(serverPacks);
      }
    } catch (err) {
      console.error("Error fetching wallet:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadWalletData();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (typeof socketBalance === "number" && wallet) {
      setWallet((prev) => (prev ? { ...prev, balance: socketBalance } : null));
    }
  }, [socketBalance]);

  const selectedPkg =
    packages.find((p) => p.id === selectedPackageId) || packages[0] || DEFAULT_RECHARGE_PACKAGES[0];

  const handlePayPackage = async (pkg: RechargePackageOption) => {
    setSelectedPackageId(pkg.id);
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsProcessingPayment(true);

    try {
      await openRazorpayStandardCheckout({
        amount: Math.round(pkg.baseAmount * 100),
        packageId: pkg.id,
        currency: "INR",
        name: "Astrowave",
        description: `Wallet Recharge ₹${pkg.baseAmount.toFixed(2)} + 18% GST ₹${pkg.gstAmount.toFixed(2)}`,
        prefill: {
          name: user?.fullName || "Seeker",
          email: user?.email || "",
          contact: user?.phone || "",
        },
        notes: {
          userId: user?.id || "",
          purpose: "wallet_recharge",
          package_id: pkg.id,
        },
        themeColor: "#F7C93E",
        onSuccess: async (resData) => {
          const credited = Number(resData.wallet_credited ?? pkg.baseAmount);
          const gstPaid = Number(resData.gst_amount ?? pkg.gstAmount);
          const totalPaid = Number(resData.total_amount ?? pkg.totalAmount);

          setSuccessMessage(
            `Payment of ₹${totalPaid.toFixed(2)} (incl. 18% GST ₹${gstPaid.toFixed(2)}) successful! ₹${credited.toFixed(2)} credited to your wallet.`
          );
          setLatestReceipt({
            orderId: resData.order_id,
            paymentId: resData.payment_id,
            invoiceNumber: resData.invoice_number,
            baseAmount: credited,
            gstAmount: gstPaid,
            totalAmount: totalPaid,
          });
          setIsProcessingPayment(false);
          await loadWalletData();
        },
        onError: (errMsg: string) => {
          setErrorMessage(errMsg);
          setIsProcessingPayment(false);
        },
        onDismiss: () => {
          setIsProcessingPayment(false);
        },
      });
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to initiate payment.");
      setIsProcessingPayment(false);
    }
  };

  const handleOpenReceipt = async (referenceId?: string) => {
    if (!referenceId) return;
    try {
      const receipt = await walletService.getReceipt(referenceId);
      setReceiptModal(receipt);
    } catch (err: any) {
      setErrorMessage(err.message || "Receipt not available for this entry.");
    }
  };

  const balance = wallet?.balance !== undefined ? Number(wallet.balance) : 0;

  return (
    <div className="min-h-screen bg-white text-[#18181B] pb-24">
      <div className="max-w-md sm:max-w-2xl mx-auto px-4 py-3 space-y-4">
        {/* Top App Bar */}
        <div className="flex items-center justify-between py-2">
          <div className="flex items-center gap-3">
            <button
              onClick={() => (returnTo ? router.push(returnTo) : router.back())}
              className="p-2 -ml-2 rounded-full hover:bg-[#FFFBEB] text-[#18181B] transition-colors"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <h1 className="text-xl font-bold text-[#18181B]">My Wallet</h1>
          </div>
          <button
            onClick={loadWalletData}
            className="p-2 rounded-full hover:bg-[#FFFBEB] text-[#18181B] transition-colors"
            title="Refresh Wallet"
          >
            <Info className="w-5 h-5" />
          </button>
        </div>

        {/* Active Chat Session Preserved Banner */}
        {isFromChat && (
          <div className="rounded-2xl bg-[#FFFBEB] border border-[#F7C93E] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <MessageCircle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-[#78350F]">Active Chat Session Preserved</p>
                <p className="text-[11px] text-[#78350F]/80">
                  Complete your recharge below and return to continue your live consultation without losing history.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => router.push(returnTo!)}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#F7C93E] text-xs font-bold text-[#78350F] hover:bg-[#FEF08A] shrink-0"
            >
              Back to Chat
            </button>
          </div>
        )}

        {/* Success Message Banner + Return to Active Chat CTA */}
        {successMessage && (
          <div className="rounded-2xl bg-[#DCFCE7] border border-emerald-300 p-4 space-y-3 text-[#166534]">
            <div className="flex items-start gap-2.5">
              <CheckCircle className="w-5 h-5 flex-shrink-0 text-[#16A34A] mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-bold">{successMessage}</p>
                {latestReceipt && (
                  <p className="text-xs font-mono text-[#166534]/90">
                    Order: {latestReceipt.orderId} • Payment: {latestReceipt.paymentId}
                    {latestReceipt.invoiceNumber ? ` • Invoice: ${latestReceipt.invoiceNumber}` : ""}
                  </p>
                )}
              </div>
            </div>
            {returnTo && (
              <button
                type="button"
                onClick={() => router.push(returnTo)}
                className="w-full py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-xs"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Return to Active Chat</span>
              </button>
            )}
          </div>
        )}

        {/* Error Message Banner */}
        {errorMessage && (
          <div className="rounded-xl bg-[#FEE2E2] border border-red-300 p-3 flex items-center gap-2.5 text-[#991B1B]">
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-[#DC2626]" />
            <span className="text-sm font-semibold">{errorMessage}</span>
          </div>
        )}

        {/* Balance Card */}
        <div className="rounded-[20px] bg-[#FEF08A] border border-[#FDE68A] p-6 text-center shadow-xs">
          <span className="text-sm font-medium text-[#78350F]/80">Available Wallet Balance</span>
          <div className="text-4xl sm:text-5xl font-bold text-[#78350F] tracking-tight my-2">
            ₹{balance.toFixed(2)}
          </div>
          <div className="inline-flex items-center justify-center gap-1.5 text-xs text-[#78350F]/80 font-medium">
            <Shield className="w-4 h-4 text-[#16A34A]" />
            <span>100% Encrypted Checkout via Razorpay</span>
          </div>
        </div>

        {/* Fixed Recharge Packages (₹100, ₹200, ₹300, ₹500, ₹1,000) */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#18181B]">Select Recharge Package</h2>
            <span className="text-[11px] font-semibold text-[#78350F] bg-[#FFFBEB] px-2.5 py-0.5 rounded-full border border-[#FDE68A]">
              +18% GST Applied Once
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {packages.map((pkg) => {
              const isSelected = pkg.id === selectedPkg.id;
              return (
                <div
                  key={pkg.id}
                  onClick={() => setSelectedPackageId(pkg.id)}
                  className={`relative rounded-2xl border p-4 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? "border-2 border-[#D97706] bg-[#FFFBEB] shadow-sm"
                      : "border border-[#FDE68A] bg-white hover:bg-[#FFFBEB]/50"
                  }`}
                >
                  {pkg.popular && (
                    <span className="absolute -top-2.5 right-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D97706] text-white text-[10px] font-bold shadow-2xs">
                      <Sparkles className="w-3 h-3" /> Popular
                    </span>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-extrabold text-[#18181B]">
                        ₹{pkg.baseAmount.toLocaleString("en-IN")}
                      </span>
                      <span className="text-[11px] font-bold text-[#16A34A] bg-[#DCFCE7] px-2 py-0.5 rounded-full">
                        Wallet Credit
                      </span>
                    </div>

                    <div className="space-y-1 text-xs text-[#71717A] border-t border-[#FDE68A]/70 pt-2">
                      <div className="flex justify-between">
                        <span>Base Recharge Amount</span>
                        <span className="font-semibold text-[#18181B]">₹{pkg.baseAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>GST ({pkg.gstRatePercent}%)</span>
                        <span className="font-semibold text-[#18181B]">+ ₹{pkg.gstAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between font-bold text-[#78350F] pt-0.5">
                        <span>Final Payable</span>
                        <span>₹{pkg.totalAmount.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isProcessingPayment}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePayPackage(pkg);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#18181B] font-bold text-xs shadow-2xs transition-all disabled:opacity-50"
                  >
                    {isProcessingPayment && isSelected ? "Processing..." : "Continue to Payment"}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Transparent Selected Package Summary */}
          <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 space-y-1.5 text-sm">
            <div className="flex items-center justify-between text-xs text-[#78350F]/80 font-semibold">
              <span>Selected Package</span>
              <span>{selectedPkg.label} Credit</span>
            </div>
            <div className="flex items-center justify-between text-[#78350F]/80">
              <span>Base Amount (Credited to Wallet)</span>
              <span className="font-semibold text-[#18181B]">₹{selectedPkg.baseAmount.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between text-[#78350F]/80">
              <span>GST (18%)</span>
              <span className="font-semibold text-[#18181B]">+ ₹{selectedPkg.gstAmount.toFixed(2)}</span>
            </div>
            <div className="border-t border-[#FDE68A] pt-1.5 flex items-center justify-between font-bold text-[#18181B]">
              <span>Total Payable Amount</span>
              <span>₹{selectedPkg.totalAmount.toFixed(2)}</span>
            </div>
          </div>

          <div className="pt-1">
            {isProcessingPayment ? (
              <div className="w-full h-12 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center gap-3 text-blue-600 font-semibold text-sm">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Processing Razorpay Checkout...</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handlePayPackage(selectedPkg)}
                className="w-full h-12 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#18181B] font-bold text-sm shadow-xs hover:shadow transition-all"
              >
                Continue to Payment — ₹{selectedPkg.totalAmount.toFixed(2)} (incl. 18% GST)
              </button>
            )}
          </div>
        </div>

        <div className="border-b border-[#FDE68A]/60 pt-2" />

        {/* Recent Transactions */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#18181B]">Recent Transactions</h2>
            <span className="text-xs text-[#71717A]">{transactions.length} entries</span>
          </div>

          {isLoading ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#D97706]" />
            </div>
          ) : transactions.length === 0 ? (
            <div className="py-12 text-center text-[#71717A] text-xs">
              No recent transactions recorded.
            </div>
          ) : (
            <div className="space-y-2">
              {transactions.map((tx: any) => {
                const isCredit = tx.type === "credit" || tx.type === "recharge";
                const canViewReceipt =
                  (tx.reference_type === "wallet_recharge" || tx.reference_type === "wallet_topup") &&
                  tx.reference_id;
                return (
                  <div
                    key={tx.id}
                    className="p-3.5 bg-white rounded-2xl border border-[#FDE68A] flex items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[#18181B] truncate">
                        {tx.description || tx.purpose || tx.type}
                      </h4>
                      <p className="text-[11px] text-[#71717A] mt-0.5">
                        {new Date(tx.created_at).toLocaleDateString()} •{" "}
                        {new Date(tx.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canViewReceipt && (
                        <button
                          type="button"
                          onClick={() => handleOpenReceipt(tx.reference_id)}
                          className="p-1.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#78350F] hover:bg-[#FEF08A]"
                          title="View GST Tax Receipt"
                        >
                          <Receipt className="w-4 h-4" />
                        </button>
                      )}
                      <div className={`text-sm font-bold ${isCredit ? "text-[#16A34A]" : "text-[#18181B]"}`}>
                        {isCredit ? "+" : "-"}₹{Number(tx.amount).toFixed(2)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Tax Receipt Modal */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#FDE68A] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#FDE68A] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#18181B]">Astrowave Tax Receipt</h3>
                <p className="text-xs font-mono text-[#78350F]">{receiptModal.invoiceNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                className="p-1.5 rounded-full hover:bg-[#FFFBEB]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#71717A]">Order ID</span>
                <span className="font-mono font-semibold">{receiptModal.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">Payment ID</span>
                <span className="font-mono font-semibold">{receiptModal.paymentId || "N/A"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">Base Wallet Credit</span>
                <span className="font-semibold">₹{Number(receiptModal.baseAmount).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">GST ({receiptModal.gstRatePercent || 18}%)</span>
                <span className="font-semibold">₹{Number(receiptModal.gstAmount).toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm border-t border-[#FDE68A] pt-2">
                <span>Total Paid</span>
                <span>₹{Number(receiptModal.totalAmount).toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WalletPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#D97706]" />
        </div>
      }
    >
      <WalletPageContent />
    </Suspense>
  );
}
