'use client';

import React, { useEffect, useRef, useState } from 'react';
import { walletService } from '../services/wallet';
import { useAuth } from '../context/AuthContext';
import { openRazorpayStandardCheckout } from '../lib/razorpay';
import { computeWalletRechargeGst } from '../lib/gst';
import { X, Wallet as WalletIcon, CheckCircle2, ShieldCheck, Zap, Loader2, AlertCircle } from 'lucide-react';

interface WalletModalProps {
  currentBalance: number;
  onClose: () => void;
  onSuccess: (newBalance: number) => void;
  suggestedAmount?: number;
}

const FIXED_PACKS = [100, 200, 300, 500, 1000] as const;

function snapToClosestPack(suggested?: number): number {
  if (!suggested || suggested <= 0) return 500;
  return FIXED_PACKS.find((p) => p >= suggested) || 1000;
}

export default function WalletModal({
  currentBalance,
  onClose,
  onSuccess,
  suggestedAmount,
}: WalletModalProps) {
  const { user } = useAuth();
  const [selectedAmount, setSelectedAmount] = useState<number>(snapToClosestPack(suggestedAmount));
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [receiptInfo, setReceiptInfo] = useState<{
    orderId?: string;
    paymentId?: string;
    invoiceNumber?: string | null;
  } | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const { baseAmount, gstAmount, totalAmount } = computeWalletRechargeGst(selectedAmount);

  const handleRecharge = async (overrideAmount?: number) => {
    const packAmount = overrideAmount || selectedAmount;
    const { baseAmount: bAmt, gstAmount: gAmt } = computeWalletRechargeGst(packAmount);
    const packageId = `pack_${packAmount}`;

    try {
      setIsLoading(true);
      setError(null);

      await openRazorpayStandardCheckout({
        amount: Math.round(bAmt * 100),
        packageId,
        currency: 'INR',
        name: 'Astrowave Consultation',
        description: `Wallet Recharge ₹${bAmt.toFixed(2)} + 18% GST ₹${gAmt.toFixed(2)}`,
        prefill: {
          name: user?.fullName || 'Customer',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        notes: {
          userId: user?.id || '',
          purpose: 'wallet_recharge',
          package_id: packageId,
        },
        themeColor: '#f59e0b',
        onSuccess: async (resData) => {
          setIsSuccess(true);
          setReceiptInfo({
            orderId: resData.order_id,
            paymentId: resData.payment_id,
            invoiceNumber: resData.invoice_number,
          });
          let freshBalance = Number(resData.wallet_balance ?? currentBalance + bAmt);
          try {
            const updatedWallet = await walletService.getWallet();
            if (updatedWallet?.balance !== undefined) {
              freshBalance = Number(updatedWallet.balance);
            }
          } catch {
            // Fall back to server verified balance
          }
          closeTimerRef.current = setTimeout(() => {
            onSuccess(freshBalance);
          }, 1200);
          setIsLoading(false);
        },
        onError: (errMessage: string) => {
          setError(errMessage);
          setIsLoading(false);
        },
        onDismiss: () => {
          setIsLoading(false);
        },
      });
    } catch (err: any) {
      setError(err.message || 'Could not initiate recharge');
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full max-w-lg rounded-3xl border border-[#FDE68A] bg-white p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-[#71717A] hover:text-[#18181B] rounded-full hover:bg-[#FFFBEB] transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        {isSuccess ? (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D] border border-emerald-300">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <h3 className="text-xl font-bold text-[#18181B]">Recharge Successful!</h3>
            <p className="text-sm text-[#71717A]">
              ₹{baseAmount.toFixed(2)} credited to your wallet (Paid ₹{totalAmount.toFixed(2)} incl. 18% GST ₹{gstAmount.toFixed(2)}).
            </p>
            {receiptInfo?.paymentId && (
              <p className="text-[11px] font-mono text-[#78350F] bg-[#FFFBEB] px-3 py-1.5 rounded-lg inline-block border border-[#FDE68A]">
                Payment ID: {receiptInfo.paymentId}
                {receiptInfo.invoiceNumber ? ` • ${receiptInfo.invoiceNumber}` : ''}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3 pr-8">
              <div className="w-11 h-11 rounded-2xl bg-[#FEF9C3] text-[#D97706] border border-[#FDE68A] flex items-center justify-center shadow-2xs shrink-0">
                <WalletIcon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#18181B]">Recharge Astrowave Wallet</h3>
                <p className="text-xs text-[#71717A] mt-0.5">
                  Current Balance:
                  <span className="font-bold text-[#78350F] bg-[#FEF08A] px-2 py-0.5 rounded-full border border-[#F7C93E] ml-1.5">
                    ₹{currentBalance.toFixed(2)}
                  </span>
                </p>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-2xl bg-[#FEE2E2] border border-red-300 text-[#991B1B] text-xs flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#18181B] mb-2">
                Select Recharge Package
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FIXED_PACKS.map((amount) => {
                  const b = computeWalletRechargeGst(amount);
                  const isSelected = selectedAmount === amount;
                  return (
                    <div
                      key={amount}
                      onClick={() => setSelectedAmount(amount)}
                      className={`p-3 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'border-2 border-[#D97706] bg-[#FFFBEB] shadow-xs'
                          : 'border border-[#FDE68A] bg-white hover:bg-[#FFFBEB]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-base font-extrabold text-[#18181B]">
                            ₹{amount.toLocaleString('en-IN')}
                          </div>
                          <div className="text-[11px] text-[#71717A]">
                            + ₹{b.gstAmount.toFixed(2)} GST (18%)
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#78350F] bg-[#FEF08A] px-2 py-0.5 rounded-lg border border-[#F7C93E]">
                          Pay ₹{b.totalAmount.toFixed(0)}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAmount(amount);
                          handleRecharge(amount);
                        }}
                        className="w-full py-1.5 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#18181B] text-xs font-bold transition-colors disabled:opacity-50"
                      >
                        Continue to Payment
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-3 space-y-1 text-xs">
              <div className="flex items-center justify-between text-[#78350F]/80">
                <span>Selected Recharge Credit</span>
                <span className="font-semibold text-[#18181B]">₹{baseAmount.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-[#78350F]/80">
                <span>GST (18%)</span>
                <span className="font-semibold text-[#18181B]">+ ₹{gstAmount.toFixed(2)}</span>
              </div>
              <div className="border-t border-[#FDE68A] pt-1 flex items-center justify-between font-bold text-sm text-[#18181B]">
                <span>Total Payable</span>
                <span>₹{totalAmount.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#71717A] font-medium">
              <ShieldCheck className="h-4 w-4 text-[#16A34A] shrink-0" />
              <span>Secured by Razorpay (UPI, Cards, Netbanking)</span>
            </div>

            <button
              onClick={() => handleRecharge()}
              disabled={isLoading}
              className="w-full py-3 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] text-[#18181B] font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#18181B]" />
                  <span>Processing Payment...</span>
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4 fill-current text-[#18181B]" />
                  <span>Continue to Payment — ₹{totalAmount.toFixed(2)}</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
