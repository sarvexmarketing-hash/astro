'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { astrologerService } from '../../services/astrologer';
import { EarningsData } from '../../lib/types';
import {
  TrendingUp,
  ShieldCheck,
  CreditCard,
  Loader2,
} from 'lucide-react';

export default function AstrologerEarningsPage() {
  const router = useRouter();
  const { isAuthenticated, isAstrologer, isLoading: authLoading } = useAuth();
  const [earningsData, setEarningsData] = useState<EarningsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || !isAstrologer)) {
      router.push('/login');
    }
  }, [authLoading, isAuthenticated, isAstrologer]);

  useEffect(() => {
    if (isAuthenticated && isAstrologer) {
      astrologerService
        .getEarnings()
        .then((data) => {
          setEarningsData(data);
        })
        .catch((err) => {
          console.error('Error fetching earnings:', err);
        })
        .finally(() => {
          setIsLoading(false);
        });
    }
  }, [isAuthenticated, isAstrologer]);

  const s = earningsData?.summary || earningsData?.earnings;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#D97706] tracking-tight flex items-center gap-2">
            <TrendingUp className="h-7 w-7 text-[#D97706]" />
            <span>Earnings & Wallet Ledger</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#71717A] mt-1">
            Authoritative backend ledger for 25% consultation share & 50% Muhurat commissions
          </p>
        </div>

        <Link
          href="/payouts"
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-slate-950 font-bold text-xs shadow-md shadow-amber-400/25 flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <CreditCard className="h-4 w-4" />
          <span>Withdrawals & Bank</span>
        </Link>
      </div>

      {/* Authoritative Balance Breakdown Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#FDE68A] shadow-xs space-y-1">
          <span className="text-[11px] text-[#71717A] font-bold uppercase">Total Earnings</span>
          <div className="text-2xl sm:text-3xl font-black text-[#18181B]">
            ₹{Number(s?.total_earned ?? 0).toFixed(2)}
          </div>
          <p className="text-[10px] text-[#A16207]">
            Consultations: ₹{Number(s?.consultation_earnings ?? 0).toFixed(2)} • Muhurat (50%): ₹{Number(s?.muhurat_earnings ?? 0).toFixed(2)}
          </p>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#FDE68A] shadow-xs space-y-1">
          <span className="text-[11px] text-[#71717A] font-bold uppercase">Available Wallet Balance</span>
          <div className="text-2xl sm:text-3xl font-black text-[#15803D]">
            ₹{Number(s?.available_balance ?? 0).toFixed(2)}
          </div>
          <p className="text-[10px] text-[#15803D]">Matches withdrawal balance</p>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#FDE68A] shadow-xs space-y-1">
          <span className="text-[11px] text-[#71717A] font-bold uppercase">Withdrawable Balance</span>
          <div className="text-2xl sm:text-3xl font-black text-[#18181B]">
            ₹{Number(s?.withdrawable_balance ?? 0).toFixed(2)}
          </div>
          <p className="text-[10px] text-[#71717A]">
            {s?.has_verified_bank ? 'Verified bank connected' : 'Verify bank account to withdraw'}
          </p>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#FDE68A] shadow-xs space-y-1">
          <span className="text-[11px] text-[#71717A] font-bold uppercase">Pending Balance</span>
          <div className="text-2xl sm:text-3xl font-black text-[#D97706]">
            ₹{Number(s?.pending_balance ?? 0).toFixed(2)}
          </div>
          <p className="text-[10px] text-[#A16207]">In-progress active sessions</p>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#FDE68A] shadow-xs space-y-1">
          <span className="text-[11px] text-[#71717A] font-bold uppercase">Processing Withdrawals</span>
          <div className="text-2xl font-black text-[#D97706]">
            ₹{Number(s?.processing_withdrawals ?? s?.pending_payout_amount ?? 0).toFixed(2)}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#FDE68A] shadow-xs space-y-1">
          <span className="text-[11px] text-[#71717A] font-bold uppercase">Completed Withdrawals</span>
          <div className="text-2xl font-black text-[#15803D]">
            ₹{Number(s?.completed_withdrawals ?? s?.withdrawn_amount ?? 0).toFixed(2)}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#FDE68A] shadow-xs space-y-1">
          <span className="text-[11px] text-[#71717A] font-bold uppercase">Failed Withdrawals</span>
          <div className="text-2xl font-black text-rose-600">
            ₹{Number(s?.failed_withdrawals ?? 0).toFixed(2)}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#FDE68A] shadow-xs space-y-1">
          <span className="text-[11px] text-[#71717A] font-bold uppercase">Today's Earnings</span>
          <div className="text-2xl font-black text-[#18181B]">
            ₹{Number(s?.today_earnings ?? 0).toFixed(2)}
          </div>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-[#FEF9C3] border border-[#FDE68A] flex items-center gap-3 text-xs text-[#78350F]">
        <ShieldCheck className="h-5 w-5 text-[#D97706] shrink-0" />
        <span>
          Single Backend Ledger Source of Truth: Every consultation settlement, withdrawal reservation, completion, and reversal receives a unique transaction ID.
        </span>
      </div>

      {/* Wallet Transaction Ledger */}
      <div className="bg-white rounded-3xl p-6 border border-[#FDE68A] shadow-xs space-y-4">
        <h2 className="text-base font-black text-[#D97706] border-b border-[#FDE68A] pb-3">
          Wallet Transaction Ledger
        </h2>

        {isLoading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#D97706]" />
          </div>
        ) : earningsData?.ledger && earningsData.ledger.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#FDE68A] text-[#71717A] font-semibold">
                  <th className="pb-3">Transaction ID</th>
                  <th className="pb-3">Type / Description</th>
                  <th className="pb-3">Date</th>
                  <th className="pb-3 text-right">Amount</th>
                  <th className="pb-3 text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FDE68A]/60 text-[#18181B]">
                {earningsData.ledger.map((tx) => {
                  const isCredit = tx.type === 'earning_credit' || tx.type === 'withdrawal_reversal' || tx.type === 'admin_adjustment';
                  return (
                    <tr key={tx.id} className="hover:bg-[#FFFDF7]">
                      <td className="py-3 font-mono text-[11px] font-bold">{tx.transaction_uid}</td>
                      <td className="py-3">
                        <span className="font-semibold capitalize">{tx.type.replace(/_/g, ' ')}</span>
                        {tx.description && <p className="text-[11px] text-[#71717A]">{tx.description}</p>}
                      </td>
                      <td className="py-3 text-[#71717A]">{new Date(tx.created_at).toLocaleString()}</td>
                      <td className={`py-3 text-right font-black ${isCredit ? 'text-[#15803D]' : 'text-[#D97706]'}`}>
                        {isCredit ? '+' : '-'}₹{Number(tx.amount).toFixed(2)}
                      </td>
                      <td className="py-3 text-right font-mono font-bold">₹{Number(tx.balance_after).toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : earningsData?.commissions && earningsData.commissions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#FDE68A] text-[#71717A] font-semibold">
                  <th className="pb-3">Date</th>
                  <th className="pb-3 text-right">Your Net Earnings (25%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FDE68A]/60 text-[#18181B]">
                {earningsData.commissions.map((comm) => {
                  const gross = Number(comm.gross_amount) || 0;
                  const rawNet = comm.provider_net_amount ?? comm.net_payout;
                  const netPayout =
                    rawNet !== undefined && rawNet !== null && !isNaN(Number(rawNet))
                      ? Number(rawNet)
                      : Number((gross * 0.25).toFixed(2));
                  return (
                    <tr key={comm.id} className="hover:bg-[#FFFDF7]">
                      <td className="py-3 text-[#71717A]">{new Date(comm.created_at).toLocaleString()}</td>
                      <td className="py-3 text-right font-black text-[#15803D]">+₹{netPayout.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 text-center text-[#71717A] text-xs">
            No transactions recorded yet. Complete consultations to build your ledger.
          </div>
        )}
      </div>
    </div>
  );
}
