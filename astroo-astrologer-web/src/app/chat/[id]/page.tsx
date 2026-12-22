'use client';

import React, { useEffect, useState, useRef, use } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';
import { useSocket } from '../../../context/SocketContext';
import { consultationsService } from '../../../services/consultations';
import { Consultation, ChatMessage } from '../../../lib/types';
import { formatCustomerDob, formatCustomerBirthTime } from '../../../lib/format-dob';
import { compressChatPhoto, resolveChatMediaUrl } from '../../../lib/chat-media';
import CustomerKundliModal from '../../../components/CustomerKundliModal';
import {
  Send,
  ArrowLeft,
  Clock,
  Coins,
  XCircle,
  CheckCheck,
  User,
  Loader2,
  Sparkles,
  Info,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  ShieldCheck,
  Camera,
  Image as ImageIcon,
  Phone,
  Video,
  X,
  ZoomIn,
} from 'lucide-react';

const QUICK_RESPONSES = [
  '🙏 Pranaam! Please share your palm photo or birth details.',
  '✋ Analyzing your palm photo: Your Life Line and Mount of Venus indicate strong vitality!',
  '✋ Your Head Line shows high analytical sharpness and leadership potential.',
  '✋ Your Fate Line reveals an auspicious financial breakthrough ahead.',
  '🪐 Your planetary positions indicate upcoming prosperity and relief.',
  '🕉️ Recommended remedy: Light a diya and chant Gayatri Mantra.',
];

export default function AstrologerChatPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const consultationId = resolvedParams.id;
  const router = useRouter();
  const { user, isAuthenticated, isAstrologer, isLoading: authLoading } = useAuth();
  const { socket, joinConsultation, leaveConsultation, sendMessage, waitingSeekers } = useSocket();

  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [selectedImageModal, setSelectedImageModal] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isEnding, setIsEnding] = useState(false);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [endedSummary, setEndedSummary] = useState<any | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isCustomerRecharging, setIsCustomerRecharging] = useState(false);
  const [rechargeGraceSeconds, setRechargeGraceSeconds] = useState<number | null>(null);
  const [showSeekerDetails, setShowSeekerDetails] = useState(true);
  const [showKundliModal, setShowKundliModal] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || !isAstrologer)) {
      router.push(`/login?redirect=/chat/${consultationId}`);
    }
  }, [authLoading, isAuthenticated, isAstrologer, consultationId]);

  // Load Consultation & Messages
  useEffect(() => {
    if (!consultationId || !user) return;

    // 1. Fetch consultation
    consultationsService.getById(consultationId).then((data) => {
      setConsultation(data);
      const startStr = data?.astrologer_joined_at;
      if (startStr) {
        const start = new Date(startStr).getTime();
        const diff = Math.max(0, Math.floor((Date.now() - start) / 1000));
        setElapsedSeconds(diff);
      }
    }).catch((err) => {
      console.error('Error fetching consultation:', err);
    });

    // 2. Fetch messages
    consultationsService.getMessages(consultationId).then((history) => {
      const deduplicated: ChatMessage[] = [];
      for (const m of history || []) {
        const mAny = m as any;
        const isDup = deduplicated.some((existing) => {
          const exAny = existing as any;
          if (existing.id && m.id && existing.id === m.id) return true;
          if (exAny._id && mAny._id && exAny._id === mAny._id) return true;
          if (
            (existing.senderId || exAny.sender_id) === (m.senderId || mAny.sender_id) &&
            (existing.content || existing.text) === (m.content || m.text)
          ) {
            const timeDiff = Math.abs(
              new Date(existing.createdAt || exAny.created_at || Date.now()).getTime() -
              new Date(m.createdAt || mAny.created_at || Date.now()).getTime()
            );
            if (timeDiff < 3000) return true;
          }
          return false;
        });
        if (!isDup) deduplicated.push(m);
      }
      setMessages(deduplicated);
      setIsLoading(false);
    }).catch(() => {
      setIsLoading(false);
    });

    // 3. Join consultation room
    joinConsultation(consultationId);

    if (socket) {
      const reJoin = () => joinConsultation(consultationId);
      socket.on('connect', reJoin);

      const handleNewMessage = (msg: any) => {
        const cId = msg.consultationId || msg.consultation_id || msg.conversationId;
        if (!cId || cId === consultationId) {
          setMessages((prev) => {
            const id = msg.id || msg._id;
            // 1. Direct ID match
            if (id && prev.some((m) => (m.id || m._id) === id)) return prev;

            // 2. Check if replacing an optimistic message
            const optIdx = prev.findIndex((m) =>
              (m.id === id || m._id === id || m.id?.startsWith('astro_') || !m.id) &&
              ((m.content || m.text) === (msg.content || msg.text))
            );
            if (optIdx !== -1) {
              const next = [...prev];
              next[optIdx] = msg;
              return next;
            }

            // 3. Deduplicate recent duplicate from same sender (never deduplicate distinct photos)
            const msgMedia = (msg.mediaUrl || msg.media_url || '') as string;
            const isDup = prev.some((m) => {
              const mAny = m as any;
              const sameSender =
                ((m.senderId || mAny.sender_id) && (m.senderId || mAny.sender_id) === (msg.senderId || msg.sender_id)) ||
                ((m.senderRole || mAny.sender_role) && (m.senderRole || mAny.sender_role) === (msg.senderRole || msg.sender_role));
              const sameContent = (m.content || m.text) === (msg.content || msg.text);
              const existingMedia = (m.mediaUrl || mAny.media_url || '') as string;
              if (sameSender && sameContent && existingMedia === msgMedia) {
                const diff = Math.abs(
                  new Date(m.createdAt || mAny.created_at || Date.now()).getTime() -
                  new Date(msg.createdAt || msg.created_at || Date.now()).getTime()
                );
                if (diff < 4000) return true;
              }
              return false;
            });
            if (isDup) return prev;

            return [...prev, msg];
          });
        }
      };

      const handleTick = (tick: any) => {
        if (tick.consultationId === consultationId && tick.elapsedSeconds !== undefined) {
          setElapsedSeconds(Number(tick.elapsedSeconds));
        }
      };

      const handleEnded = (payload?: any) => {
        const cId = payload?.consultationId || payload?.id;
        if (cId && cId !== consultationId) return;
        setShowEndConfirm(false);
        setConsultation((prev) => (prev ? { ...prev, state: 'ENDED' } : prev));
        if (payload && (payload.grossAmount !== undefined || payload.astrologerEarnings !== undefined)) {
          setEndedSummary((prev: any) => prev || payload);
        } else {
          consultationsService
            .getById(consultationId)
            .then((latest) => {
              if (!latest) return;
              setConsultation(latest);
              const gross = Number(latest.total_amount || 0);
              const net =
                latest.astrologer_earnings !== undefined && latest.astrologer_earnings !== null
                  ? Number(latest.astrologer_earnings)
                  : Number((gross * 0.25).toFixed(2));
              setEndedSummary((prev: any) =>
                prev || {
                  billedDurationSeconds: latest.total_duration_seconds ?? 0,
                  billedMinutes: Number(((latest.total_duration_seconds ?? 0) / 60).toFixed(2)),
                  grossAmount: gross,
                  astrologerEarnings: net,
                }
              );
            })
            .catch(() => {});
        }
      };

      const handleActivated = (payload?: any) => {
        const cId = payload?.consultationId || payload?.id;
        if (cId && cId !== consultationId) return;
        setConsultation((prev) =>
          prev
            ? {
                ...prev,
                state: 'ACTIVE',
                astrologer_joined_at: payload?.astrologerJoinedAt || prev.astrologer_joined_at || new Date().toISOString(),
              }
            : prev
        );
      };

      const handleRechargePaused = (payload?: any) => {
        const cId = payload?.consultationId || payload?.id;
        if (cId && cId !== consultationId) return;
        setIsCustomerRecharging(true);
        if (typeof payload?.graceSeconds === 'number') {
          setRechargeGraceSeconds(Number(payload.graceSeconds));
        }
      };

      const handleRechargeResumed = (payload?: any) => {
        const cId = payload?.consultationId || payload?.id;
        if (cId && cId !== consultationId) return;
        setIsCustomerRecharging(false);
        setRechargeGraceSeconds(null);
      };

      socket.on('chat_message', handleNewMessage);
      socket.on('consultation_tick', handleTick);
      socket.on('astrologer_joined', handleActivated);
      socket.on('consultation_started', handleActivated);
      socket.on('consultation_recharge_paused', handleRechargePaused);
      socket.on('consultation_recharge_completed', handleRechargeResumed);
      socket.on('consultation_recharge_resumed', handleRechargeResumed);
      socket.on('consultation_ended', handleEnded);
      socket.on('consultation_cancelled', handleEnded);
      socket.on('insufficient_balance', handleEnded);
      socket.on('call_ended', handleEnded);
      socket.on('call_end', handleEnded);

      return () => {
        socket.off('chat_message', handleNewMessage);
        socket.off('consultation_tick', handleTick);
        socket.off('astrologer_joined', handleActivated);
        socket.off('consultation_started', handleActivated);
        socket.off('consultation_recharge_paused', handleRechargePaused);
        socket.off('consultation_recharge_completed', handleRechargeResumed);
        socket.off('consultation_recharge_resumed', handleRechargeResumed);
        socket.off('consultation_ended', handleEnded);
        socket.off('consultation_cancelled', handleEnded);
        socket.off('insufficient_balance', handleEnded);
        socket.off('call_ended', handleEnded);
        socket.off('call_end', handleEnded);
        socket.off('connect', reJoin);
        leaveConsultation(consultationId);
      };
    }
  }, [consultationId, user?.id, socket]);

  // Fallback status sync every 3s while chat is active so customer cancel/end stops astrologer chat even if a socket event drops
  useEffect(() => {
    if (!consultationId || !consultation || ['ENDED', 'CANCELLED', 'EXPIRED', 'REFUNDED'].includes(consultation.state)) {
      return;
    }

    const pollStatus = async () => {
      try {
        const [latest, latestMessages] = await Promise.all([
          consultationsService.getById(consultationId).catch(() => null),
          consultationsService.getMessages(consultationId).catch(() => null),
        ]);

        if (Array.isArray(latestMessages) && latestMessages.length > 0) {
          setMessages((prev) => {
            let next = prev;
            for (const m of latestMessages) {
              const id = m.id || (m as any)._id;
              if (id && next.some((existing) => (existing.id || (existing as any)._id) === id)) {
                continue;
              }
              if (next === prev) next = [...prev];
              next.push(m);
            }
            return next;
          });
        }

        if (!latest) return;
        if (['ENDED', 'CANCELLED', 'EXPIRED', 'REFUNDED'].includes(latest.state)) {
          setShowEndConfirm(false);
          setConsultation(latest);
          const gross = Number(latest.total_amount || 0);
          const net =
            latest.astrologer_earnings !== undefined && latest.astrologer_earnings !== null
              ? Number(latest.astrologer_earnings)
              : Number((gross * 0.25).toFixed(2));
          setEndedSummary((prev: any) =>
            prev || {
              billedDurationSeconds: latest.total_duration_seconds ?? 0,
              billedMinutes: Number(((latest.total_duration_seconds ?? 0) / 60).toFixed(2)),
              grossAmount: gross,
              astrologerEarnings: net,
            }
          );
        }
      } catch {
        // ignore transient poll error
      }
    };

    const intervalId = setInterval(pollStatus, 3000);
    window.addEventListener('focus', pollStatus);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', pollStatus);
    };
  }, [consultationId, consultation?.state]);

  // Per-second wall-clock timer increment strictly while consultation is ACTIVE, joined, and not paused for recharge
  useEffect(() => {
    if (consultation?.state === 'ACTIVE' && consultation?.astrologer_joined_at) {
      const timer = setInterval(() => {
        if (!isCustomerRecharging) {
          setElapsedSeconds((prev) => prev + 1);
        }
        setRechargeGraceSeconds((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [consultation?.state, consultation?.astrologer_joined_at, isCustomerRecharging]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const compressed = await compressChatPhoto(file, 1400, 0.82);
      setPendingPhoto(compressed);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        setPendingPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleSendMessage = async (e?: React.FormEvent, customPhoto?: string | null) => {
    if (e) e.preventDefault();
    const content = inputText.trim();
    const activePhoto = customPhoto !== undefined ? customPhoto : pendingPhoto;

    if ((!content && !activePhoto) || !user || !consultation) return;

    setInputText('');
    setPendingPhoto(null);

    const effectiveText = content || (activePhoto ? '📷 Astrological Chart / Remedy Photo' : '');
    const tempId = `astro_${Date.now()}`;
    const optimisticMessage: ChatMessage = {
      id: tempId,
      _id: tempId,
      consultationId,
      senderId: user.id,
      senderRole: 'astrologer',
      content: effectiveText,
      text: effectiveText,
      mediaUrl: activePhoto || undefined,
      messageType: activePhoto ? 'image' : 'text',
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticMessage]);

    // Use HTTP POST /chat/send reliably for photo attachments or when socket is disconnected
    if (activePhoto || !socket || !socket.connected) {
      try {
        await consultationsService.sendMessage({
          consultationId,
          recipientId: consultation.user_id,
          content: effectiveText,
          mediaUrl: activePhoto || undefined,
          messageType: activePhoto ? 'image' : 'text',
          id: tempId,
        });
      } catch (err) {
        console.warn('HTTP chat delivery notice:', err);
      }
      return;
    }

    sendMessage({
      consultationId,
      recipientId: consultation.user_id,
      content: effectiveText,
      messageType: 'text',
      id: tempId,
    });
  };

  const handleQuickChip = (text: string) => {
    setInputText(text);
  };

  const handleEndConsultation = async () => {
    try {
      setIsEnding(true);
      const res = await consultationsService.end(consultationId, elapsedSeconds);
      setEndedSummary(res.billing || res.data);
      setConsultation((prev) => prev ? { ...prev, state: 'ENDED' } : null);
      setShowEndConfirm(false);
    } catch (err: any) {
      alert(err.message || 'Error ending consultation');
    } finally {
      setIsEnding(false);
    }
  };

  const isConsultationActive = consultation && !['ENDED', 'CANCELLED', 'EXPIRED', 'REFUNDED'].includes(consultation.state);
  const ratePerMinute = consultation?.rate_per_minute || 20;
  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  const elapsedRemainderSeconds = elapsedSeconds % 60;
  const formattedElapsed = `${String(elapsedMinutes).padStart(2, '0')}:${String(elapsedRemainderSeconds).padStart(2, '0')}`;
  const estimatedGross = Math.round(((Math.max(0, elapsedSeconds) / 60) * ratePerMinute) * 100) / 100;
  const estimatedNetEarnings = (estimatedGross * 0.25).toFixed(2);
  const astrologerRatePerMin = (Number(ratePerMinute) * 0.25).toFixed(2);
  const seekerName = consultation?.customer_name || 'Seeker';
  const formattedCustomerDob = formatCustomerDob(consultation?.customer_dob);

  return (
    <div className="max-w-4xl mx-auto h-[calc(100vh-5.5rem)] flex flex-col justify-between p-2 sm:p-4 bg-[#FFFDF7]">
      {/* ── Practitioner Consultation Header ── */}
      <div className="bg-white rounded-3xl border border-[#FDE68A] p-3.5 sm:p-4 shadow-xs mb-3 shrink-0">
        <div className="flex items-center justify-between gap-3">
          {/* Left: Back & Seeker info */}
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/requests"
              className="p-2 rounded-xl text-[#71717A] hover:text-[#18181B] hover:bg-[#FEF9C3] transition-colors"
              title="Back to Consultation Queue"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>

            <div className="w-10 h-10 rounded-2xl bg-[#FEF08A] border border-[#FDE68A] flex items-center justify-center font-bold text-sm text-[#78350F] shrink-0 shadow-2xs">
              {seekerName[0]?.toUpperCase() || 'S'}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-[#18181B] truncate">
                  {seekerName}
                </h2>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider flex items-center gap-1 ${
                    isConsultationActive
                      ? 'bg-[#DCFCE7] text-[#15803D] border border-[#86EFAC]'
                      : 'bg-zinc-100 text-zinc-600 border border-zinc-200'
                  }`}
                >
                  {isConsultationActive && <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />}
                  <span>{isConsultationActive ? 'Active' : consultation?.state || 'Connecting'}</span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <p className="text-[11px] text-[#71717A] truncate">
                  Live Vedic Chat Consultation
                </p>
              </div>
            </div>
          </div>

          {/* Right: Metrics & End Button */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Waiting Seekers Badge */}
            {waitingSeekers.length > 0 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-black shadow-xs animate-pulse">
                <span>🔔 {waitingSeekers.length} waiting in line</span>
              </div>
            )}

            {/* Live Timer Badge */}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-xs font-bold text-[#92400E]">
              <Clock className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
              <span>{formattedElapsed}</span>
            </div>

            {/* Rate & Net Earned Badge */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#DCFCE7] border border-[#86EFAC] text-xs font-bold text-[#15803D]">
              <Coins className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Earned:</span>
              <span>₹{estimatedNetEarnings}</span>
            </div>

            {isConsultationActive && (
              <>
                <button
                  type="button"
                  onClick={() => setShowKundliModal(true)}
                  className="px-2.5 py-2 rounded-xl bg-[#FEF08A] hover:bg-[#FACC15] text-[#78350F] border border-[#F7C93E] text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Open Seeker Kundali & Birth Time"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Kundali</span>
                </button>
                <button
                  type="button"
                  onClick={() => router.push(`/call/${consultationId}?type=voice&outbound=true`)}
                  className="p-2 rounded-xl bg-[#DCFCE7] hover:bg-emerald-200 text-[#166534] border border-[#86EFAC] transition-colors cursor-pointer"
                  title="Call Seeker (Voice)"
                >
                  <Phone className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => router.push(`/call/${consultationId}?type=video&outbound=true`)}
                  className="p-2 rounded-xl bg-[#E0F2FE] hover:bg-sky-200 text-[#0369A1] border border-sky-300 transition-colors cursor-pointer"
                  title="Video Call Seeker"
                >
                  <Video className="h-4 w-4" />
                </button>
              </>
            )}

            {/* End Session Button */}
            {isConsultationActive && (
              <button
                onClick={() => setShowEndConfirm(true)}
                disabled={isEnding}
                className="px-3 sm:px-4 py-2 rounded-xl bg-[#FEE2E2] hover:bg-[#EF4444] text-[#DC2626] hover:text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs border border-[#FCA5A5] active:scale-98 disabled:opacity-50"
              >
                {isEnding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">End & Settle</span>
                <span className="sm:hidden">End</span>
              </button>
            )}
          </div>
        </div>

        {formattedCustomerDob && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-2xl bg-amber-50 border border-amber-300 text-black">
            <span className="text-xs sm:text-sm font-black whitespace-nowrap">
              🎂 DOB: {formattedCustomerDob}
            </span>
            {(consultation?.customer_birth_time || consultation?.customer_birth_place) && (
              <span className="text-xs font-bold text-slate-800">
                • {[formatCustomerBirthTime(consultation?.customer_birth_time), consultation?.customer_birth_place].filter(Boolean).join(' • ')}
              </span>
            )}
          </div>
        )}

        {/* ── Collapsible Seeker Overview Card ── */}
        <div className="mt-3 pt-3 border-t border-[#FDE68A]/60">
          <button
            onClick={() => setShowSeekerDetails(!showSeekerDetails)}
            className="w-full flex items-center justify-between text-left text-xs font-bold text-[#78350F] hover:text-amber-900 transition-colors"
          >
            <span className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#B45309]" />
              <span>Seeker Consultation Context</span>
            </span>
            {showSeekerDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showSeekerDetails && (
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-[#FFFDF7] p-2.5 rounded-2xl border border-[#FDE68A]/60 text-[#71717A]">
              <div>
                <span className="block text-[10px] font-semibold text-[#A1A1AA] uppercase">Seeker Name</span>
                <span className="font-bold text-[#18181B] truncate">{seekerName}</span>
              </div>
              <div>
                <span className="block text-[10px] font-semibold text-[#A1A1AA] uppercase">Date of Birth</span>
                <span className="text-sm sm:text-base font-black text-black">{formattedCustomerDob || 'Not provided'}</span>
                {(consultation?.customer_birth_time || consultation?.customer_birth_place) && (
                  <span className="block text-xs font-semibold text-slate-800 truncate">
                    {[formatCustomerBirthTime(consultation?.customer_birth_time), consultation?.customer_birth_place]
                      .filter(Boolean)
                      .join(' • ')}
                  </span>
                )}
              </div>
              <div>
                <span className="block text-[10px] font-semibold text-[#A1A1AA] uppercase">Your Rate Per Min</span>
                <span className="font-bold text-[#18181B]">₹{astrologerRatePerMin}/min</span>
              </div>
              <div>
                <span className="block text-[10px] font-semibold text-[#A1A1AA] uppercase">Live Duration</span>
                <span className="font-bold text-[#18181B]">{formattedElapsed}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Customer Recharging Pause Notice ── */}
      {isCustomerRecharging && isConsultationActive && (
        <div className="mb-3 p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 text-amber-700 animate-spin shrink-0" />
            <div>
              <p className="font-bold">Customer is completing wallet recharge — Billing Paused</p>
              <p className="text-[11px] text-amber-800">
                Normal billing resumes automatically once payment is verified.
              </p>
            </div>
          </div>
          {rechargeGraceSeconds !== null && (
            <span className="px-2.5 py-1 rounded-full bg-amber-200 font-mono font-bold text-xs shrink-0">
              {Math.floor(rechargeGraceSeconds / 60).toString().padStart(2, '0')}:{(rechargeGraceSeconds % 60).toString().padStart(2, '0')}
            </span>
          )}
        </div>
      )}

      {/* ── Settled Summary Card (shown when session concludes) ── */}
      {endedSummary && (
        <div className="mb-3 p-4 rounded-3xl bg-[#DCFCE7] border border-[#86EFAC] text-xs space-y-2 animate-in fade-in">
          <div className="flex items-center justify-between">
            <span className="font-black text-[#15803D] text-sm flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>Consultation Completed & Settled</span>
            </span>
            <span className="text-[#166534] font-bold text-xs bg-white px-2 py-0.5 rounded-md border border-[#86EFAC]">
              Earnings Credited
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[#166534] pt-1">
            <div>Duration: <strong className="text-[#14532D]">{endedSummary.billedDurationSeconds != null && endedSummary.billedDurationSeconds < 60 ? `${endedSummary.billedDurationSeconds} sec` : `${endedSummary.billedMinutes ?? 0} min`}</strong></div>
            <div>Your Earnings (25%): <strong className="text-[#15803D] font-extrabold">₹{endedSummary.astrologerEarnings ?? (endedSummary.grossAmount ? Number((endedSummary.grossAmount * 0.25).toFixed(2)) : 0)}</strong></div>
          </div>
        </div>
      )}

      {/* ── Chat Messages Feed ── */}
      <div className="flex-1 overflow-y-auto space-y-3 p-3 sm:p-4 bg-white rounded-3xl border border-[#FDE68A] shadow-xs">
        {isLoading ? (
          <div className="flex items-center justify-center h-full space-y-2 flex-col">
            <Loader2 className="h-6 w-6 animate-spin text-[#B45309]" />
            <span className="text-xs font-semibold text-[#71717A]">Loading consultation history...</span>
          </div>
        ) : messages.length > 0 ? (
          messages.map((msg, index) => {
            const senderId = (msg as any).senderId || (msg as any).sender_id || (msg as any).sender;
            const isCustomerSender =
              (consultation?.user_id && senderId === consultation.user_id) ||
              msg.senderRole === 'customer' ||
              (msg as any).sender === 'customer';
            const isMe =
              !isCustomerSender &&
              Boolean(
                (user?.id && senderId === user.id) ||
                (consultation?.astrologer_id && senderId === consultation.astrologer_id) ||
                msg.senderRole === 'astrologer'
              );
            const isSystem =
              msg.messageType === 'system' ||
              (msg as any).message_type === 'system' ||
              msg.type === 'system' ||
              msg.senderRole === 'system';

            if (isSystem) {
              return (
                <div key={msg.id || msg._id || index} className="flex justify-center my-2">
                  <span className="max-w-md text-center inline-block px-4 py-2 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[11px] font-semibold text-[#92400E] leading-relaxed shadow-2xs">
                    {msg.content || msg.text}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={msg.id || msg._id || index}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                {!isMe && (
                  <span className="text-[10px] font-bold text-[#B45309] ml-2 mb-0.5">
                    {seekerName}
                  </span>
                )}
                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-2.5 sm:p-3 text-xs sm:text-sm leading-relaxed shadow-2xs ${
                    isMe
                      ? 'bg-[#FEF08A] text-[#78350F] border border-[#F7C93E] font-medium rounded-tr-xs'
                      : 'bg-white border border-[#FDE68A] text-[#18181B] rounded-tl-xs'
                  }`}
                >
                  {(msg.mediaUrl || (msg as any).media_url) && (
                    <div className="relative mb-2 overflow-hidden rounded-xl bg-black/10 group cursor-pointer">
                      <img
                        src={resolveChatMediaUrl(msg.mediaUrl || (msg as any).media_url)}
                        alt="Seeker Palm Photo"
                        onClick={() => setSelectedImageModal(resolveChatMediaUrl(msg.mediaUrl || (msg as any).media_url) || null)}
                        className="max-h-72 sm:max-h-96 w-full object-contain rounded-xl hover:opacity-95 transition-opacity"
                      />
                      <div className="absolute bottom-2 right-2 bg-black/70 text-white text-[10px] px-2.5 py-1 rounded-md flex items-center gap-1.5 shadow-md">
                        <ZoomIn className="w-3.5 h-3.5 text-amber-300" />
                        <span className="font-semibold">Click to examine lines</span>
                      </div>
                    </div>
                  )}
                  {msg.content || msg.text ? (
                    <p className="px-1 whitespace-pre-wrap">{msg.content || msg.text}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-[#A1A1AA] mt-0.5 px-1.5">
                  <span>
                    {msg.createdAt || (msg as any).timestamp
                      ? new Date(msg.createdAt || (msg as any).timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : ''}
                  </span>
                  {isMe && <CheckCheck className="h-3 w-3 text-[#B45309]" />}
                </div>
              </div>
            );
          })
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center text-[#71717A] space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF9C3] border border-[#FDE68A] flex items-center justify-center text-2xl font-bold text-[#A21CAF] shadow-xs">
              ॐ
            </div>
            <div>
              <p className="text-sm font-black text-[#18181B]">Consultation Chat Ready</p>
              <p className="text-xs text-[#71717A] max-w-sm mt-0.5">
                Connected live with {seekerName}. Greet the seeker or send your initial astrological remedies below.
              </p>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* ── Quick Astrological Response Chips ── */}
      {isConsultationActive && (
        <div className="py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {QUICK_RESPONSES.map((chip, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleQuickChip(chip)}
              className="text-[11px] whitespace-nowrap px-3 py-1 rounded-full bg-white hover:bg-[#FEF9C3] border border-[#FDE68A] text-[#78350F] font-semibold transition-all shadow-2xs cursor-pointer shrink-0 active:scale-95"
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {/* ── Practitioner Composer Input ── */}
      <div className="pt-1 shrink-0">
        {isConsultationActive ? (
          <div>
            {/* Pending Photo Preview Bar */}
            {pendingPhoto && (
              <div className="mb-2 p-2 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 rounded-2xl flex items-center justify-between shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <img
                    src={pendingPhoto}
                    alt="Pending upload"
                    className="w-12 h-12 object-cover rounded-xl border border-amber-300 shadow-2xs"
                  />
                  <div>
                    <span className="text-xs font-bold text-amber-950">📷 Photo Attached</span>
                    <p className="text-[10px] text-zinc-500">Will be sent to {seekerName}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingPhoto(null)}
                  className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg hover:bg-amber-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <form onSubmit={handleSendMessage} className="flex gap-2">
              <label
                className="w-12 h-12 rounded-2xl bg-white border border-[#FDE68A] hover:bg-[#FEF9C3] text-amber-800 flex items-center justify-center transition-all cursor-pointer flex-shrink-0 shadow-2xs"
                title="Take Photo with Camera"
              >
                <Camera className="w-4 h-4 text-amber-700" />
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handlePhotoSelected}
                />
              </label>

              <label
                className="w-12 h-12 rounded-2xl bg-white border border-[#FDE68A] hover:bg-[#FEF9C3] text-amber-800 flex items-center justify-center transition-all cursor-pointer flex-shrink-0 shadow-2xs"
                title="Attach Chart or Remedy Photo"
              >
                <ImageIcon className="w-4 h-4 text-amber-700" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePhotoSelected}
                />
              </label>

              <input
                type="text"
                placeholder={pendingPhoto ? "Add explanation with photo..." : "Type your astrological advice, palm reading, or remedies..."}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                className="flex-1 px-4 py-3 rounded-2xl bg-white border border-[#FDE68A] text-[#18181B] placeholder-[#A1A1AA] text-sm focus:outline-none focus:border-[#F59E0B] focus:ring-1 focus:ring-[#F59E0B] shadow-2xs transition-all"
              />
              <button
                type="submit"
                disabled={!inputText.trim() && !pendingPhoto}
                className="px-5 py-3 rounded-2xl bg-[#FEF08A] hover:bg-[#FACC15] text-[#78350F] font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer shadow-xs border border-[#F7C93E] active:scale-98 transition-all shrink-0"
              >
                <Send className="h-4 w-4 text-[#B45309]" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-white border border-[#FDE68A] text-center text-xs font-semibold text-[#71717A] shadow-xs">
            This consultation has ended.{' '}
            <Link href="/requests" className="text-[#B45309] font-bold hover:underline ml-1">
              Back to Requests Queue &rarr;
            </Link>
          </div>
        )}
      </div>

      {/* ── Image Lightbox Modal ── */}
      {showKundliModal && (
        <CustomerKundliModal
          consultationId={consultationId}
          onClose={() => setShowKundliModal(false)}
        />
      )}
      {selectedImageModal && (
        <div
          onClick={() => setSelectedImageModal(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center">
            <button
              onClick={() => setSelectedImageModal(null)}
              className="absolute -top-10 right-0 text-white/80 hover:text-white p-2"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={selectedImageModal}
              alt="Enlarged Palm Photo"
              className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
            />
            <p className="text-white/80 text-xs mt-2 font-medium">Click anywhere to close</p>
          </div>
        </div>
      )}

      {/* ── End Consultation Confirmation Modal ── */}
      {showEndConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-sm rounded-3xl bg-white border border-[#FDE68A] p-6 shadow-xl text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FEE2E2] border border-[#FCA5A5] flex items-center justify-center text-[#DC2626]">
              <XCircle className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-black text-[#18181B]">
                Conclude Consultation?
              </h3>
              <p className="text-xs text-[#71717A] mt-1">
                Ending will stop the active session timer and automatically credit your earnings.
              </p>
            </div>

            <div className="bg-[#FFFDF7] p-3 rounded-2xl border border-[#FDE68A]/60 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[#A1A1AA] block text-[10px]">Elapsed Time</span>
                <span className="font-black text-[#18181B]">{formattedElapsed}</span>
              </div>
              <div>
                <span className="text-[#A1A1AA] block text-[10px]">Net Earnings</span>
                <span className="font-black text-[#15803D]">₹{estimatedNetEarnings}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowEndConfirm(false)}
                className="py-2.5 px-4 rounded-xl border border-zinc-200 text-zinc-700 hover:bg-zinc-50 font-bold text-xs cursor-pointer"
              >
                Continue Chat
              </button>
              <button
                type="button"
                onClick={handleEndConsultation}
                disabled={isEnding}
                className="py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isEnding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>Confirm End</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
