'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { astrologerService } from '../../services/astrologer';
import { payoutsService } from '../../services/payouts';
import { EarningsSummary, PayoutAccount } from '../../lib/types';
import {
  CreditCard,
  PlusCircle,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';

function renderBankBadge(status?: string) {
  switch (status) {
    case 'verified':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#15803D] text-[10px] font-bold uppercase">
          <CheckCircle2 className="w-3 h-3" /> Verified
        </span>
      );
    case 'verification_failed':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold uppercase">
          <AlertCircle className="w-3 h-3" /> Verification Failed
        </span>
      );
    case 'verification_pending':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-[#B45309] text-[10px] font-bold uppercase">
          <Clock className="w-3 h-3" /> Verification Pending
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
          <ShieldAlert className="w-3 h-3" /> Not Connected
        </span>
      );
  }
}

export default function AstrologerPayoutsPage() {
  const router = useRouter();
  const { isAuthenticated, isAstrologer, isLoading: authLoading } = useAuth();

  const [summary, setSummary] = useState<EarningsSummary | null>(null);
  const [accounts, setAccounts] = useState<PayoutAccount[]>([]);
  const [bankStatus, setBankStatus] = useState<string>('not_connected');
  const [payoutHistory, setPayoutHistory] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Request payout form
  const [payoutAmount, setPayoutAmount] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [isRequesting, setIsRequesting] = useState(false);
  const [payoutSuccess, setPayoutSuccess] = useState<string | null>(null);
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [retryingAccountId, setRetryingAccountId] = useState<string | null>(null);

  // Add account modal
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);
  const [accType, setAccType] = useState<'bank_account' | 'upi'>('bank_account');
  const [holderName, setHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accNumber, setAccNumber] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [upiId, setUpiId] = useState('');
  const [isAddingAcc, setIsAddingAcc] = useState(false);
  const [addAccError, setAddAccError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || !isAstrologer)) {
      router.push('/login');
    }
  }, [authLoading, isAuthenticated, isAstrologer]);

  const loadPayoutData = async () => {
    try {
      setIsLoading(true);
      const [eData, accRes] = await Promise.all([
        astrologerService.getEarnings(),
        payoutsService.listAccounts(),
      ]);
      const earningsSummary = eData.summary || eData.earnings;
      setSummary(earningsSummary);
      setPayoutHistory(eData.payoutRequests || []);
      const accList = accRes.data || [];
      setAccounts(accList);
      setBankStatus(accRes.status || earningsSummary?.bank_status || 'not_connected');

      const preferred =
        accList.find((a) => a.is_verified && a.verification_status === 'verified') || accList[0];
      if (preferred) {
        setSelectedAccountId(preferred.id);
      }
    } catch (err) {
      console.error('Error loading payouts:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && isAstrologer) {
      loadPayoutData();
    }
  }, [isAuthenticated, isAstrologer]);

  const availableBalance = Number(summary?.available_balance || 0);
  const withdrawableBalance = Number(summary?.withdrawable_balance ?? 0);
  const processingWithdrawals = Number(summary?.processing_withdrawals ?? summary?.pending_payout_amount ?? 0);
  const completedWithdrawals = Number(summary?.completed_withdrawals ?? summary?.withdrawn_amount ?? 0);
  const failedWithdrawals = Number(summary?.failed_withdrawals ?? 0);
  const minWithdrawal = Number(summary?.min_withdrawal_amount || 100);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);
  const isSelectedAccountVerified = Boolean(
    selectedAccount?.is_verified && selectedAccount?.verification_status === 'verified'
  );

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(payoutAmount);
    if (!amt || amt < minWithdrawal) {
      setPayoutError(`Minimum withdrawal amount is ₹${minWithdrawal}`);
      return;
    }
    if (!selectedAccountId || !isSelectedAccountVerified) {
      setPayoutError('Please connect and verify a bank account before requesting a withdrawal.');
      return;
    }
    if (amt > withdrawableBalance) {
      setPayoutError(`Amount exceeds withdrawable balance of ₹${withdrawableBalance.toFixed(2)}`);
      return;
    }

    try {
      setIsRequesting(true);
      setPayoutError(null);
      setPayoutSuccess(null);
      await payoutsService.requestPayout({
        amount: amt,
        payoutAccountId: selectedAccountId,
      });

      setPayoutSuccess(`Withdrawal request for ₹${amt.toFixed(2)} submitted successfully!`);
      setPayoutAmount('');
      await loadPayoutData();
    } catch (err: any) {
      setPayoutError(err.message || 'Failed to submit payout request');
    } finally {
      setIsRequesting(false);
    }
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsAddingAcc(true);
      setAddAccError(null);
      const res = await payoutsService.addAccount({
        accountType: accType,
        accountHolderName: holderName.trim(),
        bankName: accType === 'bank_account' ? bankName.trim() || undefined : undefined,
        accountNumber: accType === 'bank_account' ? accNumber.trim() : undefined,
        ifscCode: accType === 'bank_account' ? ifsc.trim().toUpperCase() : undefined,
        upiId: accType === 'upi' ? upiId.trim() : undefined,
      });

      setIsAddAccountOpen(false);
      setHolderName('');
      setBankName('');
      setAccNumber('');
      setIfsc('');
      setUpiId('');
      if (res.data?.id) setSelectedAccountId(res.data.id);
      if (res.message) setPayoutSuccess(res.message);
      await loadPayoutData();
    } catch (err: any) {
      setAddAccError(err.message || 'Error saving bank account');
    } finally {
      setIsAddingAcc(false);
    }
  };

  const handleRetryVerification = async (accountId: string) => {
    try {
      setRetryingAccountId(accountId);
      setPayoutError(null);
      const res = await payoutsService.retryVerification(accountId);
      if (res.message) {
        if (res.data?.verification_status === 'verification_failed') {
          setPayoutError(res.message);
        } else {
          setPayoutSuccess(res.message);
        }
      }
      await loadPayoutData();
    } catch (err: any) {
      setPayoutError(err.message || 'Retry verification failed');
    } finally {
      setRetryingAccountId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#D97706] tracking-tight flex items-center gap-2">
            <CreditCard className="h-7 w-7 text-[#D97706]" />
            <span>Wallet & Withdrawals</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#71717A] mt-1 font-medium">
            Authoritative wallet ledger, verified bank accounts, and withdrawal tracking
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[#71717A]">Bank Status:</span>
          {renderBankBadge(bankStatus)}
        </div>
      </div>

      {/* Consistent Wallet Accounting Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-[#FDE68A] shadow-2xs">
          <span className="text-[11px] font-bold text-[#71717A] uppercase">Available Wallet</span>
          <div className="text-2xl font-black text-[#15803D] mt-1">₹{availableBalance.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-[#FDE68A] shadow-2xs">
          <span className="text-[11px] font-bold text-[#71717A] uppercase">Withdrawable Balance</span>
          <div className="text-2xl font-black text-[#18181B] mt-1">₹{withdrawableBalance.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-[#FDE68A] shadow-2xs">
          <span className="text-[11px] font-bold text-[#71717A] uppercase">Processing Withdrawals</span>
          <div className="text-2xl font-black text-[#D97706] mt-1">₹{processingWithdrawals.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-[#FDE68A] shadow-2xs">
          <span className="text-[11px] font-bold text-[#71717A] uppercase">Completed / Failed</span>
          <div className="text-lg font-black text-[#18181B] mt-1">
            ₹{completedWithdrawals.toFixed(2)}
            <span className="block text-[11px] font-semibold text-rose-600">
              Reversed/Failed: ₹{failedWithdrawals.toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Connected Bank Accounts Card (Strictly Masked) */}
        <div className="md:col-span-5 bg-white rounded-3xl p-5 sm:p-6 border border-[#FDE68A] shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#FDE68A] pb-3">
            <h2 className="text-sm font-black text-[#D97706]">Bank Account Connection</h2>
            <button
              type="button"
              onClick={() => setIsAddAccountOpen(true)}
              className="text-xs text-[#D97706] font-bold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Connect Account</span>
            </button>
          </div>

          {accounts.length === 0 ? (
            <div className="p-4 rounded-2xl bg-[#FFFDF7] border border-[#FDE68A] text-xs text-[#71717A] space-y-2">
              <p className="font-bold text-[#18181B]">Not Connected</p>
              <p>Connect your bank account to verify IFSC/account details and enable withdrawals.</p>
              <button
                type="button"
                onClick={() => setIsAddAccountOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-[#F7C93E] text-[#18181B] font-bold text-xs"
              >
                + Connect Bank Account
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  onClick={() => setSelectedAccountId(acc.id)}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition-all space-y-1.5 ${
                    selectedAccountId === acc.id
                      ? 'border-2 border-[#D97706] bg-[#FFFBEB]'
                      : 'border border-[#FDE68A] bg-white hover:bg-[#FFFDF7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#18181B] truncate">
                      {acc.bank_name || (acc.account_type === 'upi' ? 'UPI Account' : 'Bank Account')}
                    </span>
                    {renderBankBadge(acc.verification_status)}
                  </div>
                  <p className="text-xs font-mono font-semibold text-[#18181B]">
                    {acc.account_type === 'upi'
                      ? acc.upi_id
                      : `${acc.account_number_masked || '••••'} • ${acc.ifsc_code || ''}`}
                  </p>
                  <p className="text-[11px] text-[#71717A]">{acc.account_holder_name}</p>
                  {acc.failure_reason && (
                    <p className="text-[11px] text-rose-700 bg-rose-50 px-2 py-1 rounded-lg border border-rose-200">
                      {acc.failure_reason}
                    </p>
                  )}
                  {acc.verification_status !== 'verified' && (
                    <button
                      type="button"
                      disabled={retryingAccountId === acc.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRetryVerification(acc.id);
                      }}
                      className="mt-1 px-2.5 py-1 rounded-lg bg-white border border-[#FDE68A] text-[11px] font-bold text-[#B45309] hover:bg-[#FEF08A] inline-flex items-center gap-1"
                    >
                      <RefreshCw className={`w-3 h-3 ${retryingAccountId === acc.id ? 'animate-spin' : ''}`} />
                      <span>Retry Verification</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Withdrawal Form */}
        <div className="md:col-span-7 bg-white rounded-3xl p-5 sm:p-6 border border-[#FDE68A] shadow-xs space-y-5">
          <h2 className="text-base font-black text-[#D97706] border-b border-[#FDE68A] pb-3">
            Request Withdrawal
          </h2>

          {payoutSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-xs flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" />
              <span className="font-semibold">{payoutSuccess}</span>
            </div>
          )}

          {payoutError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span className="font-semibold">{payoutError}</span>
            </div>
          )}

          {!isSelectedAccountVerified && accounts.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium">
              Selected bank account is currently <strong>{selectedAccount?.verification_status?.replace('_', ' ')}</strong>. Withdrawals unlock once verified.
            </div>
          )}

          <form onSubmit={handleRequestPayout} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#18181B] mb-1.5">
                Withdrawal Amount (Min ₹{minWithdrawal})
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs font-bold text-[#71717A]">₹</span>
                <input
                  type="number"
                  placeholder="e.g. 500"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  max={availableBalance}
                  className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-[#FFFDF7] border border-[#FDE68A] text-[#18181B] text-sm focus:outline-none focus:border-[#D97706]"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={
                isRequesting ||
                withdrawableBalance < minWithdrawal ||
                !isSelectedAccountVerified
              }
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-slate-950 font-bold text-xs shadow-md shadow-amber-400/25 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isRequesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Submit Withdrawal Request</span>}
            </button>
          </form>
        </div>
      </div>

      {/* Withdrawal Request History */}
      <div className="bg-white rounded-3xl p-6 border border-[#FDE68A] shadow-xs space-y-4">
        <h2 className="text-base font-black text-[#D97706] border-b border-[#FDE68A] pb-3">
          Withdrawal Request History
        </h2>

        {isLoading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#D97706]" />
          </div>
        ) : payoutHistory.length > 0 ? (
          <div className="divide-y divide-[#FDE68A]/60">
            {payoutHistory.map((req) => {
              const statusUpper = String(req.status || '').toUpperCase();
              const isDone = statusUpper === 'COMPLETED';
              const isFailed = statusUpper === 'FAILED' || statusUpper === 'REJECTED' || statusUpper === 'CANCELLED';
              return (
                <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#18181B]">
                      Withdrawal: ₹{Number(req.amount).toFixed(2)}
                      {req.transaction_uid ? ` • ${req.transaction_uid}` : ''}
                    </p>
                    <p className="text-[11px] text-[#71717A]">
                      {new Date(req.created_at).toLocaleString()}
                      {req.account_number_masked ? ` • ${req.bank_name || 'Bank'} (${req.account_number_masked})` : ''}
                      {req.bank_reference_id ? ` • Ref: ${req.bank_reference_id}` : ''}
                    </p>
                    {req.failure_reason && isFailed && (
                      <p className="text-[11px] text-rose-700 mt-0.5">{req.failure_reason} (Reversed to wallet)</p>
                    )}
                  </div>
                  <span
                    className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0 ${
                      isDone
                        ? 'bg-emerald-100 text-[#15803D]'
                        : isFailed
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-[#B45309]'
                    }`}
                  >
                    {statusUpper}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-8 text-center text-[#71717A] text-xs">
            No withdrawal requests submitted yet.
          </div>
        )}
      </div>

      {/* Add Bank/UPI Modal */}
      {isAddAccountOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-3xl border border-[#FDE68A] bg-white p-6 shadow-2xl space-y-4">
            <button
              onClick={() => setIsAddAccountOpen(false)}
              className="absolute top-4 right-4 p-2 text-[#71717A] hover:text-[#18181B]"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-lg font-black text-[#D97706]">Connect Bank Account</h3>

            {addAccError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {addAccError}
              </div>
            )}

            <div className="flex rounded-xl bg-[#FEF9C3] p-1 border border-[#FDE68A]">
              <button
                type="button"
                onClick={() => setAccType('bank_account')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold ${
                  accType === 'bank_account' ? 'bg-amber-500 text-slate-950 shadow-xs' : 'text-[#78350F]'
                }`}
              >
                Bank Account
              </button>
              <button
                type="button"
                onClick={() => setAccType('upi')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold ${
                  accType === 'upi' ? 'bg-amber-500 text-slate-950 shadow-xs' : 'text-[#78350F]'
                }`}
              >
                UPI ID
              </button>
            </div>

            <form onSubmit={handleAddAccount} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#18181B] mb-1">Account Holder Name *</label>
                <input
                  type="text"
                  placeholder="As per bank passbook"
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FFFDF7] border border-[#FDE68A] text-[#18181B] text-xs focus:outline-none focus:border-[#D97706]"
                  required
                />
              </div>

              {accType === 'bank_account' ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-[#18181B] mb-1">Bank Name</label>
                    <input
                      type="text"
                      placeholder="e.g. State Bank of India"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#FFFDF7] border border-[#FDE68A] text-[#18181B] text-xs focus:outline-none focus:border-[#D97706]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#18181B] mb-1">Bank Account Number *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="9 to 18 digits"
                      value={accNumber}
                      onChange={(e) => setAccNumber(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#FFFDF7] border border-[#FDE68A] text-[#18181B] text-xs focus:outline-none focus:border-[#D97706]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#18181B] mb-1">IFSC Code *</label>
                    <input
                      type="text"
                      placeholder="e.g. SBIN0001234"
                      value={ifsc}
                      onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 rounded-xl bg-[#FFFDF7] border border-[#FDE68A] text-[#18181B] text-xs uppercase focus:outline-none focus:border-[#D97706]"
                      required
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-[#18181B] mb-1">UPI ID (VPA) *</label>
                  <input
                    type="text"
                    placeholder="name@okaxis / mobile@upi"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#FFFDF7] border border-[#FDE68A] text-[#18181B] text-xs focus:outline-none focus:border-[#D97706]"
                    required
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={isAddingAcc}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {isAddingAcc ? 'Validating with Razorpay...' : 'Connect & Verify Account'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
