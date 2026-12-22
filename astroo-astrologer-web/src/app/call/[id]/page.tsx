'use client';

import React, { useEffect, useState, useRef, use, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';
import { useSocket } from '../../../context/SocketContext';
import { consultationsService } from '../../../services/consultations';
import { WebRTCClient } from '../../../lib/webrtc';
import { startOutgoingRing, stopCallRing } from '../../../lib/call-audio';
import { formatCustomerDob, formatCustomerBirthTime } from '../../../lib/format-dob';
import { Consultation } from '../../../lib/types';
import CustomerKundliModal from '../../../components/CustomerKundliModal';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Phone,
  PhoneOff,
  Clock,
  Volume2,
  Sparkles,
  Loader2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

function AstrologerCallContent({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const consultationId = resolvedParams.id;
  const searchParams = useSearchParams();
  const rawType = searchParams.get('type') || 'voice';
  const callType: 'voice' | 'video' = rawType === 'video' ? 'video' : 'voice';
  const isOutbound = searchParams.get('outbound') === 'true';

  const router = useRouter();
  const { user, isAuthenticated, isAstrologer, isLoading: authLoading } = useAuth();
  const { socket, endCall, waitingSeekers, joinConsultation, dismissWaitingSeeker } = useSocket();

  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [callState, setCallState] = useState<'connecting' | 'connected' | 'ended'>('connecting');
  const [callingBackId, setCallingBackId] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [showKundliModal, setShowKundliModal] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoDisabled, setIsVideoDisabled] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [endedSummary, setEndedSummary] = useState<any | null>(null);
  const [audioPlayBlocked, setAudioPlayBlocked] = useState(false);
  const [iceStatus, setIceStatus] = useState<string>('new');
  const [isCustomerRecharging, setIsCustomerRecharging] = useState(false);
  const [rechargeGraceSeconds, setRechargeGraceSeconds] = useState<number | null>(null);
  const [includedRemainingSeconds, setIncludedRemainingSeconds] = useState<number | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const webrtcClientRef = useRef<WebRTCClient | null>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const isCallEndedRef = useRef<boolean>(false);
  const readyPingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const peerReadyRef = useRef<boolean>(false);

  const unlockRemoteAudio = () => {
    if (callType === 'video' && remoteVideoRef.current) {
      remoteVideoRef.current.muted = false;
      remoteVideoRef.current.volume = 1.0;
      remoteVideoRef.current.play().then(() => setAudioPlayBlocked(false)).catch(() => {});
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = callType === 'video';
      remoteAudioRef.current.volume = 1.0;
      remoteAudioRef.current.play().then(() => setAudioPlayBlocked(false)).catch(() => setAudioPlayBlocked(true));
    }
  };

  useEffect(() => {
    if (isOutbound && callState === 'connecting' && !isCallEndedRef.current) {
      startOutgoingRing();
    } else {
      stopCallRing();
    }
    return () => stopCallRing();
  }, [isOutbound, callState]);

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || !isAstrologer)) {
      router.push(`/login?redirect=/call/${consultationId}`);
    }
  }, [authLoading, isAuthenticated, isAstrologer, consultationId, router]);

  const releaseMediaElements = () => {
    try {
      if (localVideoRef.current) localVideoRef.current.srcObject = null;
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    } catch {
      // ignore
    }
  };

  const stopRecorderCleanup = () => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    mediaRecorderRef.current = null;
    if (recordedStreamRef.current) {
      recordedStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      recordedStreamRef.current = null;
    }
  };

  const terminateCallLocally = () => {
    isCallEndedRef.current = true;
    stopCallRing();
    if (readyPingTimerRef.current) {
      clearInterval(readyPingTimerRef.current);
      readyPingTimerRef.current = null;
    }
    stopRecorderCleanup();
    if (webrtcClientRef.current) {
      webrtcClientRef.current.markEnded();
      webrtcClientRef.current.dispose();
      webrtcClientRef.current = null;
    }
    releaseMediaElements();
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setCallState('ended');
  };

  useEffect(() => {
    if (!consultationId || !user?.id || !socket || isCallEndedRef.current) return;

    const TERMINAL_STATES = new Set(['ENDED', 'CANCELLED', 'EXPIRED', 'REFUNDED']);
    let isCleanedUp = false;
    const sessionId = `cses_${consultationId}_${Date.now()}`;
    peerReadyRef.current = false;
    setMediaError(null);

    if (webrtcClientRef.current) {
      webrtcClientRef.current.dispose();
      webrtcClientRef.current = null;
    }

    const client = new WebRTCClient({
      consultationId,
      sessionId,
      type: callType,
      socket,
      isInitiator: isOutbound,
      currentUserId: user.id,
      onRemoteStream: (stream) => {
        if (isCleanedUp || isCallEndedRef.current) return;
        stream.getAudioTracks().forEach((t) => {
          t.enabled = true;
        });
        if (callType === 'video' && remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream;
          remoteVideoRef.current.muted = false;
          remoteVideoRef.current.volume = 1.0;
          remoteVideoRef.current.play().then(() => setAudioPlayBlocked(false)).catch(() => setAudioPlayBlocked(true));
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = stream;
          remoteAudioRef.current.muted = callType === 'video';
          remoteAudioRef.current.volume = 1.0;
          remoteAudioRef.current
            .play()
            .then(() => setAudioPlayBlocked(false))
            .catch(() => setAudioPlayBlocked(true));
        }
      },
      onIceConnectionStateChange: (ice) => {
        if (isCleanedUp || isCallEndedRef.current) return;
        setIceStatus(ice);
        if (ice === 'connected' || ice === 'completed') {
          setCallState('connected');
          socket.emit('call_connected', { consultationId, sessionId });
          unlockRemoteAudio();
        } else if (ice === 'failed') {
          setMediaError('Voice connection could not reach seeker (network NAT blocked direct audio). Tap Retry or check network.');
        }
      },
      onConnectionStateChange: (state) => {
        if (isCleanedUp || isCallEndedRef.current) return;
        if (state === 'connected') {
          setCallState('connected');
          socket.emit('call_connected', { consultationId, sessionId });
          unlockRemoteAudio();
        }
        if (state === 'closed') {
          terminateCallLocally();
        }
      },
    });

    webrtcClientRef.current = client;

    Promise.all([
      consultationsService.getById(consultationId).catch(() => null),
      client.initialize(),
    ])
      .then(([data, localStream]) => {
        if (data && !isCleanedUp) {
          setConsultation(data);
        }
        if (
          isCleanedUp ||
          isCallEndedRef.current ||
          (data?.state && TERMINAL_STATES.has(data.state))
        ) {
          terminateCallLocally();
          return;
        }
        // Now that WebRTC client & signaling listeners are active and consultation is non-terminal:
        joinConsultation(consultationId);

        if (isOutbound) {
          const callerName =
            (user as any)?.astrologerProfile?.display_name ||
            (user as any)?.fullName ||
            (user as any)?.name ||
            'Astrologer';
          socket.emit('call_invite', {
            consultationId,
            type: callType,
            sessionId,
            callerName,
          });

          let statusTick = 0;
          readyPingTimerRef.current = setInterval(() => {
            if (isCleanedUp || isCallEndedRef.current || !webrtcClientRef.current) {
              if (readyPingTimerRef.current) {
                clearInterval(readyPingTimerRef.current);
                readyPingTimerRef.current = null;
              }
              return;
            }
            if (webrtcClientRef.current.hasRemoteDescription()) {
              stopCallRing();
              if (readyPingTimerRef.current) clearInterval(readyPingTimerRef.current);
              readyPingTimerRef.current = null;
              return;
            }
            socket.emit('join_consultation', { consultationId });
            if (peerReadyRef.current) {
              webrtcClientRef.current.createAndSendOffer(true).catch(() => {});
            }
            statusTick += 1;
            if (statusTick % 3 === 0) {
              consultationsService
                .getById(consultationId)
                .then((fresh) => {
                  if (fresh?.state && TERMINAL_STATES.has(fresh.state)) {
                    terminateCallLocally();
                  }
                })
                .catch(() => {});
            }
          }, 1000);
        } else {
          socket.emit('call_accept', { consultationId, sessionId });
          socket.emit('call_ready', { consultationId, sessionId });

          // Fast 800ms readiness heartbeat until SDP offer arrives
          readyPingTimerRef.current = setInterval(() => {
            if (isCleanedUp || isCallEndedRef.current || !webrtcClientRef.current) {
              if (readyPingTimerRef.current) {
                clearInterval(readyPingTimerRef.current);
                readyPingTimerRef.current = null;
              }
              return;
            }
            if (webrtcClientRef.current.hasRemoteDescription()) {
              if (readyPingTimerRef.current) clearInterval(readyPingTimerRef.current);
              readyPingTimerRef.current = null;
              return;
            }
            socket.emit('join_consultation', { consultationId });
            socket.emit('call_ready', { consultationId, sessionId });
          }, 800);
        }

        if (callType === 'video' && localVideoRef.current) {
          localVideoRef.current.srcObject = localStream;
          localVideoRef.current.play().catch(() => {});
        }

        // Avoid running concurrent MediaRecorder + WebRTC on mobile browsers (prevents Android Chromium Aw Snap crashes)
        const isMobile =
          typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

        if (!isMobile && typeof MediaRecorder !== 'undefined') {
          try {
            const audioTracks = localStream.getAudioTracks();
            if (audioTracks.length > 0) {
              const audioOnlyStream = new MediaStream(audioTracks.map((t) => t.clone()));
              recordedStreamRef.current = audioOnlyStream;
              const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
              const recorder = mimeType
                ? new MediaRecorder(audioOnlyStream, { mimeType, audioBitsPerSecond: 32000 })
                : new MediaRecorder(audioOnlyStream);
              recordedChunksRef.current = [];
              recorder.ondataavailable = (event) => {
                if (event.data && event.data.size > 0 && recordedChunksRef.current.length < 300) {
                  recordedChunksRef.current.push(event.data);
                }
              };
              recorder.start(2000);
              mediaRecorderRef.current = recorder;
            }
          } catch (recErr) {
            console.warn('Astrologer MediaRecorder init notice:', recErr);
          }
        }
      })
      .catch((err) => {
        if (isCleanedUp) return;
        console.error('WebRTC astrologer init error:', err);
        setMediaError(err?.message || 'Unable to access microphone/camera. Please allow permission in browser settings.');
      });

    const handlePeerAccepted = (payload: any) => {
      if (!isOutbound) return;
      if (payload?.consultationId && payload.consultationId !== consultationId) return;
      peerReadyRef.current = true;
      stopCallRing();
      webrtcClientRef.current?.createAndSendOffer(true).catch(() => {});
    };

    const handleCallEnd = (payload: any) => {
      if (payload?.consultationId && payload.consultationId !== consultationId) return;
      socket.emit('leave_consultation', { consultationId });
      terminateCallLocally();
    };

    const handleSocketReconnect = () => {
      if (isCallEndedRef.current) return;
      joinConsultation(consultationId);
      if (isOutbound) {
        if (peerReadyRef.current) {
          webrtcClientRef.current?.createAndSendOffer(true).catch(() => {});
        }
      } else {
        socket.emit('call_ready', { consultationId, sessionId });
      }
    };

    const handleConsultationTick = (tick: any) => {
      if (tick?.consultationId && tick.consultationId !== consultationId) return;
      if (tick?.elapsedSeconds !== undefined) {
        setCallDuration(Number(tick.elapsedSeconds));
      }
      if (tick?.billingMode === 'MUHURAT_INCLUDED_CONSULTATION' && typeof tick.remainingSeconds === 'number') {
        setIncludedRemainingSeconds(Number(tick.remainingSeconds));
      }
    };

    const handleRechargePaused = (payload: any) => {
      if (payload?.consultationId && payload.consultationId !== consultationId) return;
      setIsCustomerRecharging(true);
      if (typeof payload?.graceSeconds === 'number') {
        setRechargeGraceSeconds(Number(payload.graceSeconds));
      }
    };

    const handleRechargeResumed = (payload: any) => {
      if (payload?.consultationId && payload.consultationId !== consultationId) return;
      setIsCustomerRecharging(false);
      setRechargeGraceSeconds(null);
    };

    socket.on('connect', handleSocketReconnect);
    socket.on('call_accept', handlePeerAccepted);
    socket.on('call_accepted', handlePeerAccepted);
    socket.on('call_ready', handlePeerAccepted);
    socket.on('consultation_accepted', handlePeerAccepted);
    socket.on('consultation_started', handlePeerAccepted);
    socket.on('consultation_tick', handleConsultationTick);
    socket.on('consultation_recharge_paused', handleRechargePaused);
    socket.on('consultation_recharge_completed', handleRechargeResumed);
    socket.on('consultation_recharge_resumed', handleRechargeResumed);
    socket.on('call_end', handleCallEnd);
    socket.on('call_ended', handleCallEnd);
    socket.on('call_reject', handleCallEnd);
    socket.on('call_rejected', handleCallEnd);
    socket.on('consultation_ended', handleCallEnd);
    socket.on('consultation_cancelled', handleCallEnd);

    return () => {
      isCleanedUp = true;
      if (readyPingTimerRef.current) {
        clearInterval(readyPingTimerRef.current);
        readyPingTimerRef.current = null;
      }
      stopRecorderCleanup();
      if (webrtcClientRef.current) {
        webrtcClientRef.current.dispose();
        webrtcClientRef.current = null;
      }
      releaseMediaElements();
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
      socket.off('connect', handleSocketReconnect);
      socket.off('call_accept', handlePeerAccepted);
      socket.off('call_accepted', handlePeerAccepted);
      socket.off('call_ready', handlePeerAccepted);
      socket.off('consultation_accepted', handlePeerAccepted);
      socket.off('consultation_started', handlePeerAccepted);
      socket.off('consultation_tick', handleConsultationTick);
      socket.off('consultation_recharge_paused', handleRechargePaused);
      socket.off('consultation_recharge_completed', handleRechargeResumed);
      socket.off('consultation_recharge_resumed', handleRechargeResumed);
      socket.off('call_end', handleCallEnd);
      socket.off('call_ended', handleCallEnd);
      socket.off('call_reject', handleCallEnd);
      socket.off('call_rejected', handleCallEnd);
      socket.off('consultation_ended', handleCallEnd);
      socket.off('consultation_cancelled', handleCallEnd);
    };
  }, [consultationId, user?.id, socket, callType, isOutbound, joinConsultation, retryTick]);

  useEffect(() => {
    if (!audioPlayBlocked) return;
    const handleGesture = () => unlockRemoteAudio();
    window.addEventListener('pointerdown', handleGesture, { passive: true });
    return () => window.removeEventListener('pointerdown', handleGesture);
  });

  useEffect(() => {
    if (callState === 'connected') {
      timerIntervalRef.current = setInterval(() => {
        if (!isCustomerRecharging) {
          setCallDuration((d) => d + 1);
          setIncludedRemainingSeconds((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
        }
        setRechargeGraceSeconds((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
      }, 1000);
    } else if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
    }
    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
  }, [callState, isCustomerRecharging]);

  const handleToggleAudio = () => {
    if (webrtcClientRef.current) {
      webrtcClientRef.current.toggleAudio(isAudioMuted);
      setIsAudioMuted(!isAudioMuted);
    }
  };

  const handleToggleVideo = () => {
    if (webrtcClientRef.current) {
      webrtcClientRef.current.toggleVideo(isVideoDisabled);
      setIsVideoDisabled(!isVideoDisabled);
    }
  };

  const handleEndCall = async () => {
    try {
      const finalDuration = callDuration;
      isCallEndedRef.current = true;
      stopCallRing();
      if (readyPingTimerRef.current) {
        clearInterval(readyPingTimerRef.current);
        readyPingTimerRef.current = null;
      }
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      setCallState('ended');

      endCall({
        consultationId,
        sessionId: `cses_${consultationId}`,
        durationSeconds: finalDuration,
      });

      let audioBase64 = '';
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
          if (recordedChunksRef.current.length > 0) {
            const audioBlob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });
            audioBase64 = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve((reader.result as string) || '');
              reader.onerror = () => resolve('');
              reader.readAsDataURL(audioBlob);
            });
          }
        } catch (recErr) {
          console.warn('Call recording processing error:', recErr);
        }
      }
      stopRecorderCleanup();
      recordedChunksRef.current = [];

      if (webrtcClientRef.current) {
        webrtcClientRef.current.markEnded();
        webrtcClientRef.current.dispose();
        webrtcClientRef.current = null;
      }
      releaseMediaElements();

      const res = await consultationsService.end(consultationId, {
        durationSeconds: finalDuration,
        audioBase64: audioBase64 || undefined,
      });
      setEndedSummary(res.billing || res.data);
    } catch {
      setCallState('ended');
    }
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
  };

  const formattedCustomerDob = formatCustomerDob(consultation?.customer_dob);
  const formattedCustomerTob = formatCustomerBirthTime(consultation?.customer_birth_time);
  const formattedCustomerGender = consultation?.customer_gender
    ? consultation.customer_gender.trim().replace(/^./, (c) => c.toUpperCase())
    : null;
  const formattedCustomerPob = consultation?.customer_birth_place?.trim() || null;
  const nextWaitingSeekers = waitingSeekers.filter((s) => s.consultationId !== consultationId);

  const handleCallBackSeeker = async (seeker: (typeof waitingSeekers)[number]) => {
    try {
      setCallingBackId(seeker.consultationId);
      await consultationsService.accept(seeker.consultationId);
      dismissWaitingSeeker(seeker.consultationId);
      if (seeker.type === 'chat') {
        router.push(`/chat/${seeker.consultationId}`);
      } else {
        router.push(`/call/${seeker.consultationId}?type=${seeker.type}&outbound=true`);
      }
    } catch (err: any) {
      alert(err?.message || 'Unable to return call to waiting seeker');
      setCallingBackId(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto min-h-[85vh] flex flex-col justify-between">
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Top Header */}
      <div className="rounded-2xl bg-white p-4 flex items-center justify-between gap-3 border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-black flex flex-wrap items-center gap-2">
            <span>Customer: {consultation?.customer_name || 'Seeker'}</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-black font-bold uppercase tracking-wider">
              {callType.toUpperCase()} CONSULTATION
            </span>
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-black mt-1 font-mono">
            <span className="flex items-center gap-1 text-black font-bold">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              <span>{formatTime(callDuration)}</span>
            </span>
            <span>•</span>
            {consultation?.billing_mode === 'MUHURAT_INCLUDED_CONSULTATION' ? (
              <span className="text-emerald-700 font-bold">
                🎁 Included 5-Min Muhurat Call ({formatTime(includedRemainingSeconds ?? Math.max(0, Number(consultation.included_duration_seconds || 300) - Number(consultation.consumed_duration_seconds || 0)))} left • 50% Muhurat Commission)
              </span>
            ) : (
              <span className="text-emerald-700 font-bold">
                Your Earning: ₹{((consultation?.rate_per_minute || 25) * 0.25).toFixed(2)}/min
              </span>
            )}
            {formattedCustomerDob && (
              <>
                <span>•</span>
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 border-2 border-amber-400 text-black font-sans text-xs sm:text-sm font-black whitespace-nowrap">
                  🎂 DOB: {formattedCustomerDob}
                </span>
              </>
            )}
          </div>
        </div>

        {waitingSeekers.length > 0 && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 text-black text-xs font-black shadow-xs">
            <Clock className="w-3.5 h-3.5 text-black" />
            <span>🔔 {waitingSeekers.length} {waitingSeekers.length === 1 ? 'seeker' : 'seekers'} waiting</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowKundliModal(true)}
            className="px-3 py-1.5 rounded-xl bg-[#FEF08A] hover:bg-[#FACC15] text-[#78350F] border border-[#F7C93E] text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Kundali</span>
          </button>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              callState === 'connected'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                : 'bg-slate-100 text-black border border-slate-300'
            }`}
          >
            {callState === 'connected' ? 'Connected' : callState === 'ended' ? 'Ended' : 'Connecting...'}
          </span>
        </div>
      </div>

      {showKundliModal && (
        <CustomerKundliModal
          consultationId={consultationId}
          onClose={() => setShowKundliModal(false)}
        />
      )}

      {isCustomerRecharging && callState !== 'ended' && (
        <div className="mt-3 p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 text-amber-700 animate-spin shrink-0" />
            <div>
              <p className="font-bold">Customer is completing a wallet recharge</p>
              <p className="text-[11px] text-amber-800">
                Billing timer is safely paused while payment finishes — do not disconnect.
              </p>
            </div>
          </div>
          {rechargeGraceSeconds !== null && (
            <span className="px-2.5 py-1 rounded-full bg-amber-200 font-mono font-bold text-xs shrink-0">
              {formatTime(rechargeGraceSeconds)}
            </span>
          )}
        </div>
      )}

      {mediaError && (
        <div className="mt-3 p-4 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-xs space-y-2.5">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Microphone / Camera Permission Needed</p>
              <p className="text-rose-800 mt-0.5">{mediaError}</p>
              <p className="text-[11px] text-rose-700 mt-1">
                Tap the lock/settings icon next to <strong>astrowave.it.com</strong> → <strong>Permissions</strong> → Allow <strong>Microphone</strong>, then tap Retry.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: callType === 'video' });
                  s.getTracks().forEach((t) => t.stop());
                  isCallEndedRef.current = false;
                  setMediaError(null);
                  setCallState('connecting');
                  setRetryTick((n) => n + 1);
                } catch (permErr: any) {
                  setMediaError(permErr?.message || 'Permission still blocked in browser site settings.');
                }
              }}
              className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Allow Mic &amp; Retry</span>
            </button>
            <Link href="/requests" className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold">
              Back to Queue
            </Link>
          </div>
        </div>
      )}

      {/* Video / Audio Stage */}
      <div className="my-4 flex-1 relative rounded-3xl overflow-hidden bg-white border border-slate-200 flex items-center justify-center min-h-[380px] shadow-sm">
        {callType === 'video' ? (
          <>
            <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
            <div className="absolute top-4 left-4 z-20 rounded-2xl bg-white/95 border-2 border-amber-400 px-3.5 py-2.5 shadow-lg max-w-[65%] space-y-0.5 text-left">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">Customer Birth Details</p>
              <p className="text-xs sm:text-sm font-black text-black">Name - {consultation?.customer_name || 'Seeker'}</p>
              {formattedCustomerGender && (
                <p className="text-xs font-bold text-black">Gender - {formattedCustomerGender}</p>
              )}
              <p className="text-xs sm:text-sm font-black text-black">DOB - {formattedCustomerDob || 'Not provided'}</p>
              {formattedCustomerTob && (
                <p className="text-xs font-bold text-black">TOB - {formattedCustomerTob}</p>
              )}
              {formattedCustomerPob && (
                <p className="text-xs font-bold text-black">POB - {formattedCustomerPob}</p>
              )}
            </div>
            <div className="absolute top-4 right-4 w-32 h-44 rounded-2xl overflow-hidden border-2 border-amber-500/60 shadow-xl bg-white z-20">
              <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            </div>
          </>
        ) : (
          <div className="text-center space-y-5 p-6 w-full flex flex-col items-center">
            <div className="relative mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-tr from-amber-400 to-amber-500 text-black shadow-lg shadow-amber-500/25">
              <Volume2 className="h-12 w-12" />
            </div>
            <div className="space-y-3 w-full max-w-sm">
              <h3 className="text-2xl font-bold text-black">{consultation?.customer_name || 'Seeker'}</h3>
              <div className="mx-auto w-full rounded-2xl bg-white border-2 border-amber-400 px-5 py-3.5 shadow-xs text-left space-y-1">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 mb-1">Birth Details</p>
                <p className="text-sm font-bold text-black">Name - {consultation?.customer_name || 'Seeker'}</p>
                {formattedCustomerGender && (
                  <p className="text-sm font-bold text-black">Gender - {formattedCustomerGender}</p>
                )}
                <p className="text-base font-black text-black">DOB - {formattedCustomerDob || 'Not provided'}</p>
                {formattedCustomerTob && (
                  <p className="text-sm font-bold text-black">TOB - {formattedCustomerTob}</p>
                )}
                {formattedCustomerPob && (
                  <p className="text-sm font-bold text-black">POB - {formattedCustomerPob}</p>
                )}
              </div>
              <p className="text-xs font-semibold text-black text-center">
                {callState === 'connected'
                  ? 'Live Audio Consultation In Progress'
                  : iceStatus === 'checking'
                  ? 'Establishing encrypted audio path...'
                  : isOutbound
                  ? 'Calling back waiting seeker... Ringing customer phone'
                  : 'Waiting for seeker audio connection...'}
              </p>
              {audioPlayBlocked && (
                <button
                  type="button"
                  onClick={unlockRemoteAudio}
                  className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-black font-bold text-xs shadow-lg animate-pulse cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Tap Here to Hear Voice</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Ended Overlay */}
        {callState === 'ended' && (
          <div className="absolute inset-0 bg-white/95 z-30 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <div className="h-16 w-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Sparkles className="h-8 w-8" />
            </div>
            <h3 className="text-xl font-bold text-black">Call Completed &amp; Settled</h3>
            {endedSummary && (
              <div className="max-w-xs w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs space-y-2 text-black">
                <div className="flex justify-between">
                  <span>Duration:</span>
                  <strong className="text-black">{endedSummary.billedDurationSeconds != null && endedSummary.billedDurationSeconds < 60 ? `${endedSummary.billedDurationSeconds} sec` : `${endedSummary.billedMinutes ?? 0} min`}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Net Earnings (25%):</span>
                  <strong className="text-emerald-700">
                    ₹{endedSummary.astrologerEarnings ?? (endedSummary.grossAmount ? Number((endedSummary.grossAmount * 0.25).toFixed(2)) : 0)}
                  </strong>
                </div>
              </div>
            )}
            {nextWaitingSeekers.length > 0 && (
              <div className="max-w-sm w-full bg-amber-50 border border-amber-300 rounded-2xl p-4 text-left space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-black">
                  🔔 {nextWaitingSeekers.length} Waiting {nextWaitingSeekers.length === 1 ? 'Seeker' : 'Seekers'} in Queue
                </p>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-black truncate">{nextWaitingSeekers[0].customerName}</p>
                    <p className="text-[11px] text-black uppercase">{nextWaitingSeekers[0].type} consultation waiting</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCallBackSeeker(nextWaitingSeekers[0])}
                    disabled={Boolean(callingBackId)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {callingBackId === nextWaitingSeekers[0].consultationId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Phone className="h-3.5 w-3.5" />
                    )}
                    <span>{nextWaitingSeekers[0].type === 'chat' ? 'Start Chat' : 'Call Back Now'}</span>
                  </button>
                </div>
              </div>
            )}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link href="/requests" className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-black font-bold text-xs">
                Back to Queue
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      {callState !== 'ended' && (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={handleToggleAudio}
            className={`p-4 rounded-full border transition-all cursor-pointer ${
              isAudioMuted ? 'bg-rose-50 border-rose-300 text-rose-700' : 'bg-slate-100 border-slate-300 text-black hover:bg-slate-200'
            }`}
          >
            {isAudioMuted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
          </button>

          {callType === 'video' && (
            <button
              type="button"
              onClick={handleToggleVideo}
              className={`p-4 rounded-full border transition-all cursor-pointer ${
                isVideoDisabled ? 'bg-rose-50 border-rose-300 text-rose-700' : 'bg-slate-100 border-slate-300 text-black hover:bg-slate-200'
              }`}
            >
              {isVideoDisabled ? <VideoOff className="h-6 w-6" /> : <Video className="h-6 w-6" />}
            </button>
          )}

          <button
            type="button"
            onClick={handleEndCall}
            className="px-6 py-4 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-2 shadow-xl shadow-rose-600/30 cursor-pointer"
          >
            <PhoneOff className="h-6 w-6" />
            <span className="text-sm">End Call</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default function AstrologerCallPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-[85vh] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
        </div>
      }
    >
      <AstrologerCallContent {...props} />
    </Suspense>
  );
}
