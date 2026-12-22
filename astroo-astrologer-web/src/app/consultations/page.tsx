'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { consultationsService } from '../../services/consultations';
import { astrologerService } from '../../services/astrologer';
import { EarningsData } from '../../lib/types';
import {
  Phone,
  PhoneOff,
  MessageSquare,
  Home,
  User,
  RotateCcw,
  Loader2,
  Sparkles,
} from 'lucide-react';

interface HistoryItem {
  id: string;
  name: string;
  avatar: string;
  time: string;
  type: 'call' | 'chat';
  durationText: string;
  earningsText: string;
  isMissed?: boolean;
}

function AstrologerConsultationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const { isAuthenticated, isAstrologer, isLoading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<'recent' | 'missed' | 'muhurat'>(
    tabParam === 'muhurat' ? 'muhurat' : 'recent'
  );
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [missedItems, setMissedItems] = useState<HistoryItem[]>([]);
  const [muhuratOrders, setMuhuratOrders] = useState<any[]>([]);
  const [muhuratActionId, setMuhuratActionId] = useState<string | null>(null);
  const [muhuratError, setMuhuratError] = useState<string | null>(null);
  const [muhuratSuccess, setMuhuratSuccess] = useState<string | null>(null);
  const [openSubmitOrderId, setOpenSubmitOrderId] = useState<string | null>(null);
  const [muhuratForm, setMuhuratForm] = useState({
    recommendedDate: '',
    recommendedTime: '',
    tithi: '',
    nakshatra: '',
    suitableTimings: '',
    additionalInstructions: '',
    astrologerRemarks: '',
  });
  const [submittingDetailsId, setSubmittingDetailsId] = useState<string | null>(null);
  const [earnings, setEarnings] = useState<EarningsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || !isAstrologer)) {
      router.push('/login');
    }
  }, [authLoading, isAuthenticated, isAstrologer, router]);

  useEffect(() => {
    if (isAuthenticated && isAstrologer) {
      loadHistory();
      const onAssigned = () => loadHistory();
      window.addEventListener('astro_muhurat_assigned', onAssigned);
      return () => window.removeEventListener('astro_muhurat_assigned', onAssigned);
    }
  }, [isAuthenticated, isAstrologer]);

  const handleMuhuratAction = async (
    orderId: string,
    action: 'ACCEPT' | 'REJECT' | 'START' | 'COMPLETE'
  ) => {
    let reason: string | undefined;
    if (action === 'REJECT') {
      reason = window.prompt('Please provide a reason for declining (Admin will reassign):') || 'Unavailable for requested time';
    }
    try {
      setMuhuratActionId(orderId);
      setMuhuratError(null);
      await consultationsService.respondMuhuratOrder(orderId, action, reason);
      await loadHistory();
    } catch (err: any) {
      setMuhuratError(err.message || 'Failed to update Muhurat booking status');
    } finally {
      setMuhuratActionId(null);
    }
  };

  const handleOpenSubmitMuhurat = (order: any) => {
    setMuhuratError(null);
    setMuhuratSuccess(null);
    setOpenSubmitOrderId(order.id);
    setMuhuratForm({
      recommendedDate: order.recommended_muhurat_date
        ? String(order.recommended_muhurat_date).slice(0, 10)
        : String(order.start_date || '').slice(0, 10),
      recommendedTime: order.recommended_time || order.requested_time || '',
      tithi: order.tithi || '',
      nakshatra: order.nakshatra || '',
      suitableTimings: order.suitable_timings || '',
      additionalInstructions: order.additional_instructions || '',
      astrologerRemarks: order.astrologer_remarks || '',
    });
  };

  const handleSendMuhuratDetails = async (e: React.FormEvent, orderId: string) => {
    e.preventDefault();
    try {
      setSubmittingDetailsId(orderId);
      setMuhuratError(null);
      setMuhuratSuccess(null);
      const result = await consultationsService.submitMuhuratDetails(orderId, muhuratForm);
      setOpenSubmitOrderId(null);
      const vShare = Number(result?.commission?.vendorCommission ?? result?.order?.vendor_commission ?? 0);
      setMuhuratSuccess(
        `Muhurat details sent to customer chat & saved! 50% Commission (₹${vShare.toFixed(2)}) credited.`
      );
      await loadHistory();
    } catch (err: any) {
      setMuhuratError(err?.message || 'Failed to submit finalized Muhurat details');
    } finally {
      setSubmittingDetailsId(null);
    }
  };

  const loadHistory = async () => {
    try {
      setIsLoading(true);
      const [historyRes, earningsRes, muhuratRes] = await Promise.allSettled([
        consultationsService.getHistory(),
        astrologerService.getEarnings(),
        consultationsService.listMuhuratOrders(),
      ]);

      if (earningsRes.status === 'fulfilled') {
        setEarnings(earningsRes.value);
      }

      if (muhuratRes.status === 'fulfilled' && Array.isArray(muhuratRes.value)) {
        setMuhuratOrders(muhuratRes.value);
      }

      if (historyRes.status === 'fulfilled' && historyRes.value && historyRes.value.length > 0) {
        const liveCalls: HistoryItem[] = [];
        const liveMissed: HistoryItem[] = [];

        for (const c of historyRes.value) {
          const isCall = c.type === 'call' || c.type === 'video';
          const isMissed = c.state === 'CANCELLED' || c.state === 'EXPIRED';
          const dSec = c.total_duration_seconds || 0;
          const mins = Math.floor(dSec / 60);
          const secs = dSec % 60;
          const durText = isMissed
            ? 'Missed Call'
            : mins > 0 && secs > 0
            ? `${mins} min ${secs} sec`
            : mins > 0
            ? `${mins} min`
            : `${secs} sec`;

          const amountVal =
            c.astrologer_earnings !== undefined && c.astrologer_earnings !== null
              ? Number(c.astrologer_earnings)
              : c.total_amount
              ? Number(c.total_amount) * 0.25
              : 0;
          const earnText = `₹ ${amountVal.toFixed(2)}`;
          const timeStr = c.created_at
            ? new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '';

          const item: HistoryItem = {
            id: c.id,
            name: c.customer_name || 'Seeker',
            avatar: c.customer_avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
            time: timeStr,
            type: isCall ? 'call' : 'chat',
            durationText: durText,
            earningsText: earnText,
            isMissed,
          };

          if (isMissed) {
            liveMissed.push(item);
          } else {
            liveCalls.push(item);
          }
        }

        setHistoryItems(liveCalls);
        setMissedItems(liveMissed);
      } else {
        setHistoryItems([]);
        setMissedItems([]);
      }
    } catch (err) {
      console.error('Failed to load consultation history:', err);
    } finally {
      setIsLoading(false);
    }
  };

  if (authLoading || (isLoading && !earnings)) {
    return (
      <div className="min-h-screen bg-[#FFF5F0] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#FA5A2A]" />
      </div>
    );
  }

  const displayedList = activeTab === 'recent' ? historyItems : missedItems;
  const availableVal = earnings?.summary?.available_balance ?? earnings?.earnings?.available_balance ?? 0;
  const balanceDisplay = Number(availableVal).toFixed(2);

  return (
    <div className="min-h-screen bg-[#FFF5F0] text-[#1F1F1F] pb-24 -m-4 sm:-m-6 lg:-m-8 p-4 sm:p-6 lg:p-8">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between pt-2">
          <h1 className="text-3xl font-extrabold text-[#1F1F1F] tracking-tight">History & Bookings</h1>

          <Link
            href="/payouts"
            className="bg-white px-4 py-2 rounded-full shadow-sm border border-amber-300 flex items-center gap-1 shrink-0 whitespace-nowrap"
          >
            <span className="text-base sm:text-lg font-black text-[#15803D]">₹</span>
            <span className="text-base sm:text-lg font-black text-[#15803D] tracking-tight">
              {balanceDisplay}
            </span>
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            onClick={() => setActiveTab('recent')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-xs ${
              activeTab === 'recent'
                ? 'bg-[#FA5A2A] text-white shadow-orange-300/40'
                : 'bg-white text-[#1F1F1F] border border-orange-100 hover:bg-orange-50/50'
            }`}
          >
            <Phone className={`w-4 h-4 ${activeTab === 'recent' ? 'text-white' : 'text-[#FA5A2A]'}`} />
            <span>Consultations ({historyItems.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('missed')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-xs ${
              activeTab === 'missed'
                ? 'bg-[#FA5A2A] text-white shadow-orange-300/40'
                : 'bg-white text-[#1F1F1F] border border-orange-100 hover:bg-orange-50/50'
            }`}
          >
            <PhoneOff className={`w-4 h-4 ${activeTab === 'missed' ? 'text-white' : 'text-[#71717A]'}`} />
            <span>Missed ({missedItems.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('muhurat')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-xs ${
              activeTab === 'muhurat'
                ? 'bg-[#FA5A2A] text-white shadow-orange-300/40'
                : 'bg-white text-[#1F1F1F] border border-orange-100 hover:bg-orange-50/50'
            }`}
          >
            <Sparkles className={`w-4 h-4 ${activeTab === 'muhurat' ? 'text-white' : 'text-[#D97706]'}`} />
            <span>Muhurat Bookings ({muhuratOrders.length})</span>
          </button>
        </div>

        {activeTab === 'muhurat' ? (
          <div className="space-y-3 pt-2">
            {muhuratError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold">
                {muhuratError}
              </div>
            )}
            {muhuratSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold">
                {muhuratSuccess}
              </div>
            )}
            {muhuratOrders.length === 0 ? (
              <div className="py-12 text-center bg-white rounded-3xl border border-orange-100 text-xs text-[#71717A]">
                No assigned Muhurat bookings yet.
              </div>
            ) : (
              muhuratOrders.map((m) => {
                const st = String(m.status || '').toUpperCase();
                const isBusyAction = muhuratActionId === m.id;
                const remainingIncluded = Number(
                  m.remaining_included_seconds ?? (m.included_duration_seconds ?? 300) - (m.consumed_duration_seconds ?? 0)
                );
                const remLabel = `${String(Math.floor(Math.max(0, remainingIncluded) / 60)).padStart(2, '0')}:${String(Math.max(0, remainingIncluded) % 60).padStart(2, '0')}`;
                const isSubmitted = m.muhurat_submission_status === 'SUBMITTED' || Boolean(m.recommended_muhurat_date);
                const vendorShare = Number(m.vendor_commission || Number(m.amount) * 0.5);
                return (
                <div
                  key={m.id}
                  className="bg-white rounded-2xl border border-[#FDE68A] p-4 shadow-2xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#18181B]">
                        {m.service_icon || '🕉️'} {m.event_name || m.service_name}
                      </h3>
                      {m.telugu_name && <p className="text-xs font-semibold text-[#B45309]">{m.telugu_name}</p>}
                      <p className="text-xs text-[#71717A] mt-1">
                        Customer: <strong>{m.customer_display_name || 'Seeker'}</strong>
                        {m.customer_contact_phone ? ` (${m.customer_contact_phone})` : ''} • {m.place || 'India'}
                      </p>
                      <p className="text-[11px] text-[#71717A]">
                        Date: {String(m.start_date || '').slice(0, 10)}
                        {m.requested_time ? ` • Time: ${m.requested_time}` : ''}
                        {m.notes ? ` • Notes: ${m.notes}` : ''}
                      </p>
                      <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                        🎁 Included 5-Min Call: {String(m.consultation_status || 'READY').replace(/_/g, ' ')} ({remLabel} left)
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm font-black text-[#15803D]">
                        ₹{Number(m.amount).toLocaleString('en-IN')}
                      </span>
                      <span className="block text-[11px] font-bold text-emerald-700">
                        Your 50%: ₹{vendorShare.toFixed(0)} {m.commission_credited ? '✓' : ''}
                      </span>
                      <span className="block text-[10px] uppercase font-bold text-[#B45309] mt-0.5">
                        {st.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-orange-100">
                    {(st === 'ASSIGNED' || st === 'CONFIRMED') && (
                      <>
                        <button
                          type="button"
                          disabled={isBusyAction}
                          onClick={() => handleMuhuratAction(m.id, 'ACCEPT')}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          Accept Booking
                        </button>
                        <button
                          type="button"
                          disabled={isBusyAction}
                          onClick={() => handleMuhuratAction(m.id, 'REJECT')}
                          className="px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {st === 'ACCEPTED' && (
                      <button
                        type="button"
                        disabled={isBusyAction}
                        onClick={() => handleMuhuratAction(m.id, 'START')}
                        className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                      >
                        Start Work
                      </button>
                    )}

                    {m.consultation_id && remainingIncluded > 0 && st !== 'REJECTED' && (
                      <Link
                        href={`/call/${m.consultation_id}?type=voice&outbound=true`}
                        className="px-3.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-[#78350F] border border-amber-300 font-bold text-xs"
                      >
                        📞 Included 5-Min Call
                      </Link>
                    )}

                    {st !== 'REJECTED' && (
                      <button
                        type="button"
                        onClick={() =>
                          openSubmitOrderId === m.id ? setOpenSubmitOrderId(null) : handleOpenSubmitMuhurat(m)
                        }
                        className="px-3.5 py-1.5 rounded-xl bg-[#FEF08A] hover:bg-[#FACC15] text-[#78350F] border border-[#F7C93E] font-bold text-xs cursor-pointer"
                      >
                        {isSubmitted ? 'Update Muhurat Details' : 'Submit Muhurat Details'}
                      </button>
                    )}

                    {m.muhurat_chat_consultation_id && (
                      <Link
                        href={`/chat/${m.muhurat_chat_consultation_id}`}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs"
                      >
                        💬 Open Customer Chat
                      </Link>
                    )}
                  </div>

                  {isSubmitted && openSubmitOrderId !== m.id && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                      <p className="font-bold text-emerald-900">✓ Finalized Muhurat Sent to Customer</p>
                      <p className="text-[11px] text-[#18181B]">
                        Date: <strong>{String(m.recommended_muhurat_date || '').slice(0, 10)}</strong> • Time: <strong>{m.recommended_time}</strong> • Tithi: <strong>{m.tithi}</strong> • Nakshatra: <strong>{m.nakshatra}</strong>
                      </p>
                      <p className="text-[11px] text-[#18181B]">Suitable Timings: {m.suitable_timings}</p>
                    </div>
                  )}

                  {openSubmitOrderId === m.id && (
                    <form
                      onSubmit={(e) => handleSendMuhuratDetails(e, m.id)}
                      className="p-4 rounded-2xl bg-[#FFFDF7] border border-[#FDE68A] space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-black text-[#92400E] uppercase tracking-wider">
                          Submit Muhurat Details
                        </h4>
                        <button
                          type="button"
                          onClick={() => setOpenSubmitOrderId(null)}
                          className="text-xs font-bold text-[#71717A] hover:text-[#18181B]"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-[#18181B] mb-1">
                            Recommended Muhurat Date *
                          </label>
                          <input
                            type="date"
                            required
                            value={muhuratForm.recommendedDate}
                            onChange={(e) =>
                              setMuhuratForm((p) => ({ ...p, recommendedDate: e.target.value }))
                            }
                            className="w-full px-3 py-2 rounded-xl border border-[#FDE68A] bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#18181B] mb-1">
                            Recommended Time *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. 07:15 AM - 08:45 AM IST"
                            value={muhuratForm.recommendedTime}
                            onChange={(e) =>
                              setMuhuratForm((p) => ({ ...p, recommendedTime: e.target.value }))
                            }
                            className="w-full px-3 py-2 rounded-xl border border-[#FDE68A] bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#18181B] mb-1">
                            Tithi *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Shukla Paksha Panchami"
                            value={muhuratForm.tithi}
                            onChange={(e) => setMuhuratForm((p) => ({ ...p, tithi: e.target.value }))}
                            className="w-full px-3 py-2 rounded-xl border border-[#FDE68A] bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#18181B] mb-1">
                            Nakshatra *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Rohini Nakshatra"
                            value={muhuratForm.nakshatra}
                            onChange={(e) =>
                              setMuhuratForm((p) => ({ ...p, nakshatra: e.target.value }))
                            }
                            className="w-full px-3 py-2 rounded-xl border border-[#FDE68A] bg-white text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#18181B] mb-1">
                          Suitable Timings *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Abhijit Muhurat 11:48 AM - 12:34 PM, Amrit Kalam 07:15 AM - 08:45 AM"
                          value={muhuratForm.suitableTimings}
                          onChange={(e) =>
                            setMuhuratForm((p) => ({ ...p, suitableTimings: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-[#FDE68A] bg-white text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#18181B] mb-1">
                          Additional Instructions
                        </label>
                        <textarea
                          rows={2}
                          placeholder="Ritual preparations, direction to face, Sankalpam notes..."
                          value={muhuratForm.additionalInstructions}
                          onChange={(e) =>
                            setMuhuratForm((p) => ({ ...p, additionalInstructions: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-[#FDE68A] bg-white text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#18181B] mb-1">
                          Astrologer&apos;s Remarks
                        </label>
                        <textarea
                          rows={2}
                          placeholder="Personal blessings and planetary remarks..."
                          value={muhuratForm.astrologerRemarks}
                          onChange={(e) =>
                            setMuhuratForm((p) => ({ ...p, astrologerRemarks: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-[#FDE68A] bg-white text-xs"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submittingDetailsId === m.id}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs cursor-pointer disabled:opacity-50"
                      >
                        {submittingDetailsId === m.id ? 'Sending to Customer...' : 'Send to Customer'}
                      </button>
                    </form>
                  )}
                </div>
                );
              })
            )}
          </div>
        ) : displayedList.length === 0 ? (
          <div className="py-12 text-center bg-white rounded-3xl border border-orange-100 text-xs text-[#71717A]">
            No consultation records found yet.
          </div>
        ) : (
          <div className="bg-transparent divide-y divide-orange-100/70 pt-2">
            {displayedList.map((item) => (
              <div
                key={item.id}
                className="py-4 flex items-center justify-between gap-3 group transition-colors hover:bg-white/40 px-2 rounded-2xl"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="relative w-12 h-12 rounded-full overflow-hidden shrink-0 bg-orange-100 border border-orange-200/60 shadow-xs">
                    <Image
                      src={item.avatar}
                      alt={item.name}
                      width={48}
                      height={48}
                      className="w-full h-full object-cover"
                      unoptimized
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold text-[#1F1F1F] truncate leading-tight">
                      {item.name}
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-[#71717A] mt-1 font-normal">
                      <span>{item.time}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        {item.isMissed ? (
                          <PhoneOff className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        ) : item.type === 'call' ? (
                          <Phone className="w-3.5 h-3.5 text-[#1F1F1F] shrink-0" />
                        ) : (
                          <MessageSquare className="w-3.5 h-3.5 text-[#1F1F1F] shrink-0" />
                        )}
                        <span>{item.durationText}</span>
                      </span>
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <span className={`text-[15px] font-semibold ${item.isMissed ? 'text-zinc-400' : 'text-[#1F1F1F]'}`}>
                    {item.earningsText}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-orange-100 shadow-[0_-4px_16px_rgba(0,0,0,0.04)] px-6 py-2.5 flex items-center justify-around max-w-2xl mx-auto">
        <Link href="/dashboard" className="flex flex-col items-center py-1 px-3 text-[#71717A] hover:text-[#1F1F1F]">
          <Home className="w-5 h-5" />
          <span className="text-[11px] font-medium mt-1">Home</span>
        </Link>
        <Link href="/consultations" className="flex flex-col items-center py-1 px-3 text-[#FA5A2A] font-bold">
          <RotateCcw className="w-5 h-5 text-[#FA5A2A]" />
          <span className="text-[11px] font-bold mt-1 text-[#FA5A2A]">History</span>
        </Link>
        <Link href="/requests" className="flex flex-col items-center py-1 px-3 text-[#71717A] hover:text-[#1F1F1F]">
          <MessageSquare className="w-5 h-5" />
          <span className="text-[11px] font-medium mt-1">Chats</span>
        </Link>
        <Link href="/profile" className="flex flex-col items-center py-1 px-3 text-[#71717A] hover:text-[#1F1F1F]">
          <User className="w-5 h-5" />
          <span className="text-[11px] font-medium mt-1">Profile</span>
        </Link>
      </nav>
    </div>
  );
}

export default function AstrologerConsultationsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FFF5F0] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#FA5A2A]" />
        </div>
      }
    >
      <AstrologerConsultationsContent />
    </Suspense>
  );
}
