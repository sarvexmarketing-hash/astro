"use client";

import React, { useEffect, useState, useRef, use, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { astrologersService } from "@/services/astrologers";
import { consultationsService } from "@/services/consultations";
import { RechargePackageOption, walletService } from "@/services/wallet";
import { useSocket } from "@/context/SocketContext";
import { useAuth } from "@/context/AuthContext";
import { WebRTCClient } from "@/lib/webrtc";
import { startOutgoingRing, stopCallRing, unlockCallAudio } from "@/lib/call-audio";
import InSessionRechargePanel, { formatCountdownMmSs } from "@/components/InSessionRechargePanel";
import { Astrologer, Consultation } from "@/lib/types";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

function CallScreenContent({ targetId }: { targetId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isCaller = searchParams.get("caller") === "true";
  const isIncoming = searchParams.get("incoming") === "true";
  const callTypeParam = searchParams.get("type");
  const sessionParam = searchParams.get("session");
  const isVideo = callTypeParam === "video" || searchParams.get("isVideo") === "true";
  const callType: "voice" | "video" = isVideo ? "video" : "voice";

  const { user } = useAuth();
  const { socket, joinConsultation, sendCallInvite, endCall } = useSocket();
  const [astrologer, setAstrologer] = useState<Astrologer | null>(null);
  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [callState, setCallState] = useState<"Ringing" | "Queued" | "Connecting" | "Connected" | "Ended">("Ringing");
  const [queuePosition, setQueuePosition] = useState<number>(1);
  const [callError, setCallError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(isVideo);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [audioPlayBlocked, setAudioPlayBlocked] = useState(false);
  const [iceStatus, setIceStatus] = useState<string>("new");
  const [liveBalance, setLiveBalance] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [graceSecondsRemaining, setGraceSecondsRemaining] = useState<number | null>(null);
  const [billingPaused, setBillingPaused] = useState(false);
  const [isMandatoryGrace, setIsMandatoryGrace] = useState(false);
  const [showRechargePanel, setShowRechargePanel] = useState(false);
  const [hasDismissedAutoPanel, setHasDismissedAutoPanel] = useState(false);
  const [lowBalanceWarningText, setLowBalanceWarningText] = useState<string | null>(null);
  const [rechargePackages, setRechargePackages] = useState<RechargePackageOption[]>([]);
  const [thresholdConfig, setThresholdConfig] = useState({
    lowBalanceWarningSeconds: 120,
    rechargeTriggerSeconds: 60,
    paymentGraceSeconds: 120,
  });

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const webrtcClientRef = useRef<WebRTCClient | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const activeConsultationIdRef = useRef<string | null>(null);
  const peerReadyRef = useRef<boolean>(false);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const isCallEndedRef = useRef<boolean>(false);
  const isQueuedRef = useRef<boolean>(false);
  const syncTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const userNameRef = useRef<string>(user?.fullName || "Seeker");
  userNameRef.current = user?.fullName || "Seeker";

  const unlockRemoteAudio = () => {
    const audioEl = remoteAudioRef.current;
    const videoEl = remoteVideoRef.current;
    if (isVideo && videoEl) {
      videoEl.muted = !isSpeakerOn;
      videoEl.volume = 1.0;
      videoEl.play().then(() => setAudioPlayBlocked(false)).catch(() => {});
    }
    if (audioEl) {
      audioEl.muted = isVideo ? true : !isSpeakerOn;
      audioEl.volume = 1.0;
      audioEl.play().then(() => setAudioPlayBlocked(false)).catch(() => setAudioPlayBlocked(true));
    }
  };

  const ratePerMin =
    consultation?.billing_mode === "MUHURAT_INCLUDED_CONSULTATION"
      ? 0
      : (astrologer?.call_per_minute_rate || consultation?.rate_per_minute || astrologer?.per_minute_rate || 25) + (isVideo ? 10 : 0);
  const isIncludedMuhuratCall = consultation?.billing_mode === "MUHURAT_INCLUDED_CONSULTATION";
  const includedTotalSecs = Number(consultation?.included_duration_seconds || 300);
  const initialIncludedRemaining = Math.max(
    0,
    includedTotalSecs - Number(consultation?.consumed_duration_seconds || 0)
  );
  const astrologerName = astrologer?.display_name || consultation?.astrologer_name || "Astrologer";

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
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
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
    if (syncTimerRef.current) {
      clearInterval(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    stopRecorderCleanup();
    if (webrtcClientRef.current) {
      webrtcClientRef.current.markEnded();
      webrtcClientRef.current.dispose();
      webrtcClientRef.current = null;
    }
    releaseMediaElements();
    setCallState("Ended");
  };

  useEffect(() => {
    if (!targetId || !socket || isCallEndedRef.current) return;

    const TERMINAL_STATES = new Set(["ENDED", "CANCELLED", "EXPIRED", "REFUNDED"]);
    let isCleanedUp = false;
    isQueuedRef.current = false;
    setCallError(null);
    if (isIncoming) {
      setCallState((prev) => (prev === "Connected" || prev === "Ended" ? prev : "Connecting"));
    }

    const bootstrapCall = async () => {
      try {
        if (isCallEndedRef.current) return;
        let cons: Consultation | null = consultation;
        let astro: Astrologer | null = astrologer;

        if (!cons?.id) {
          if (isCaller || isIncoming) {
            cons = await consultationsService.getById(targetId);
            if (isCleanedUp || isCallEndedRef.current) return;
            if (cons?.astrologer_id) {
              astro = await astrologersService.getById(cons.astrologer_id).catch(() => null);
            }
          } else {
            // Run astrologer lookup first; if targetId is an astrologer, surface request errors (offline/balance/etc.) directly
            const fetchedAstro = await astrologersService.getById(targetId).catch(() => null);
            if (isCleanedUp || isCallEndedRef.current) return;
            astro = fetchedAstro;

            if (fetchedAstro?.id) {
              cons = await consultationsService.request({
                astrologer_id: targetId,
                type: isVideo ? "video" : "call",
              });
            } else {
              const requestedCons = await consultationsService
                .request({
                  astrologer_id: targetId,
                  type: isVideo ? "video" : "call",
                })
                .catch(() => null);
              if (isCleanedUp || isCallEndedRef.current) return;
              if (requestedCons?.id) {
                cons = requestedCons;
              } else {
                cons = await consultationsService.getById(targetId);
                if (cons?.astrologer_id && !astro) {
                  astro = await astrologersService.getById(cons.astrologer_id).catch(() => null);
                }
              }
            }
          }
        }

        if (isCleanedUp || isCallEndedRef.current || !cons?.id) return;

        if (TERMINAL_STATES.has(cons.state)) {
          setAstrologer(astro);
          setConsultation(cons);
          activeConsultationIdRef.current = cons.id;
          terminateCallLocally();
          return;
        }

        setAstrologer(astro);
        setConsultation(cons);
        activeConsultationIdRef.current = cons.id;

        const sessionId = sessionParam || `cses_${cons.id}_${Date.now()}`;
        joinConsultation(cons.id);

        const isBusyQueued =
          !isIncoming &&
          cons.state === "REQUESTED" &&
          Boolean((cons as any)?.astrologer_is_busy || astro?.is_busy);

        if (isBusyQueued) {
          isQueuedRef.current = true;
          stopCallRing();
          setQueuePosition((cons as any)?.queue_position || 1);
          setCallState("Queued");

          syncTimerRef.current = setInterval(async () => {
            if (isCleanedUp || isCallEndedRef.current) return;
            try {
              const latest = await consultationsService.getById(cons!.id);
              if (isCleanedUp || isCallEndedRef.current || !latest) return;
              if (latest.queue_position) setQueuePosition(latest.queue_position);
              if (TERMINAL_STATES.has(latest.state)) {
                terminateCallLocally();
              } else if (!latest.astrologer_is_busy && latest.state === "REQUESTED") {
                // Keep socket room joined so astrologer's return call_invite arrives immediately
                socket.emit("join_consultation", { consultationId: cons!.id });
              }
            } catch {
              // ignore transient queue poll error
            }
          }, 3000);
          return;
        }

        if (!isIncoming) {
          sendCallInvite({
            consultationId: cons.id,
            type: isVideo ? "video" : "voice",
            sessionId,
            callerName: userNameRef.current,
          });
        }

        if (webrtcClientRef.current) {
          webrtcClientRef.current.dispose();
          webrtcClientRef.current = null;
        }

        const client = new WebRTCClient({
          consultationId: cons.id,
          sessionId,
          type: callType,
          socket,
          isInitiator: !isIncoming,
          currentUserId: user?.id,
          onRemoteStream: (stream) => {
            if (isCleanedUp) return;
            remoteStreamRef.current = stream;
            stream.getAudioTracks().forEach((t) => {
              t.enabled = true;
            });
            if (isVideo && remoteVideoRef.current) {
              remoteVideoRef.current.srcObject = stream;
              remoteVideoRef.current.muted = !isSpeakerOn;
              remoteVideoRef.current.volume = 1.0;
              remoteVideoRef.current.play().then(() => setAudioPlayBlocked(false)).catch(() => setAudioPlayBlocked(true));
            }
            if (remoteAudioRef.current) {
              remoteAudioRef.current.srcObject = stream;
              remoteAudioRef.current.muted = isVideo ? true : !isSpeakerOn;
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
            if (ice === "connected" || ice === "completed") {
              setCallState("Connected");
              socket.emit("call_connected", { consultationId: cons.id, sessionId });
              unlockRemoteAudio();
            } else if (ice === "failed") {
              setCallError(
                "Voice connection could not reach peer (network firewall/NAT blocked direct audio). Tap Retry or check network."
              );
            }
          },
          onConnectionStateChange: (state) => {
            if (isCleanedUp || isCallEndedRef.current) return;
            if (state === "connected") {
              setCallState("Connected");
              socket.emit("call_connected", { consultationId: cons.id, sessionId });
              unlockRemoteAudio();
            }
            if (state === "closed") {
              terminateCallLocally();
            }
          },
        });

        webrtcClientRef.current = client;

        const localStream = await client.initialize();
        if (isCleanedUp) {
          client.dispose();
          return;
        }

        // Wait to send offer until callee mounts /call/[id] & emits call_accept/call_ready,
        // or send immediately if consultation is already ACCEPTED/ACTIVE / peer already accepted.
        if (!isIncoming && (peerReadyRef.current || cons.state === "ACCEPTED" || cons.state === "ACTIVE")) {
          setCallState((prev) => (prev === "Connected" ? prev : "Connecting"));
          await client.createAndSendOffer(true);
        }

        // Periodic fallback sync while waiting for answer (handles missed socket alerts or reconnects)
        if (!isIncoming) {
          syncTimerRef.current = setInterval(async () => {
            if (isCleanedUp || isCallEndedRef.current || !webrtcClientRef.current) {
              if (syncTimerRef.current) {
                clearInterval(syncTimerRef.current);
                syncTimerRef.current = null;
              }
              return;
            }
            if (webrtcClientRef.current.hasRemoteDescription()) {
              if (syncTimerRef.current) clearInterval(syncTimerRef.current);
              syncTimerRef.current = null;
              return;
            }
            socket.emit("join_consultation", { consultationId: cons.id });
            if (peerReadyRef.current) {
              await webrtcClientRef.current.createAndSendOffer(true);
            } else {
              try {
                const latest = await consultationsService.getById(cons.id);
                if (isCleanedUp || isCallEndedRef.current) return;
                if (latest?.state && TERMINAL_STATES.has(latest.state)) {
                  terminateCallLocally();
                } else if (latest?.state === "ACCEPTED" || latest?.state === "ACTIVE") {
                  peerReadyRef.current = true;
                  setCallState((prev) => (prev === "Connected" || prev === "Ended" ? prev : "Connecting"));
                  await webrtcClientRef.current?.createAndSendOffer(true);
                }
              } catch {
                // ignore transient poll errors
              }
            }
          }, 1200);
        }

        if (isVideo && localVideoRef.current) {
          localVideoRef.current.srcObject = localStream;
          localVideoRef.current.play().catch(() => {});
        }

        // Skip concurrent MediaRecorder on mobile browsers to prevent Android Chrome Aw Snap crashes
        const isMobile =
          typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

        if (!isMobile && typeof MediaRecorder !== "undefined") {
          try {
            const audioTracks = localStream.getAudioTracks();
            if (audioTracks.length > 0) {
              const audioOnlyStream = new MediaStream(audioTracks.map((t) => t.clone()));
              recordedStreamRef.current = audioOnlyStream;
              const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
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
            console.warn("MediaRecorder initialization notice:", recErr);
          }
        }
      } catch (err: any) {
        if (isCleanedUp) return;
        console.error("Call initialization failed:", err);
        setCallError(err?.message || "Unable to connect call. Please verify wallet balance and microphone permissions.");
        setCallState("Ended");
      }
    };

    bootstrapCall();

    const handlePeerAccepted = (payload: any) => {
      if (isCallEndedRef.current || isQueuedRef.current) return;
      if (payload?.consultationId && payload.consultationId !== activeConsultationIdRef.current) return;
      peerReadyRef.current = true;
      setCallState((prev) => (prev === "Connected" || prev === "Ended" ? prev : "Connecting"));
      if (!isIncoming && webrtcClientRef.current) {
        webrtcClientRef.current.createAndSendOffer(true);
      }
    };

    const handleCallQueued = (payload: any) => {
      if (isCallEndedRef.current) return;
      if (payload?.consultationId && activeConsultationIdRef.current && payload.consultationId !== activeConsultationIdRef.current) return;
      isQueuedRef.current = true;
      stopCallRing();
      setQueuePosition(payload?.queuePosition || 1);
      setCallState("Queued");
      if (webrtcClientRef.current) {
        webrtcClientRef.current.markEnded();
        webrtcClientRef.current.dispose();
        webrtcClientRef.current = null;
      }
      releaseMediaElements();
    };

    const handleCallEnded = (payload: any) => {
      if (payload?.consultationId && activeConsultationIdRef.current && payload.consultationId !== activeConsultationIdRef.current) return;
      if (activeConsultationIdRef.current) {
        socket.emit("leave_consultation", { consultationId: activeConsultationIdRef.current });
      }
      terminateCallLocally();
    };

    const handleCallMissed = (payload: any) => {
      if (payload?.consultationId && activeConsultationIdRef.current && payload.consultationId !== activeConsultationIdRef.current) return;
      terminateCallLocally();
      setCallError(
        "Astrologer did not answer in time. Zero balance was deducted. You can request a callback or choose another online astrologer."
      );
    };

    const handleConsultationTick = (tick: any) => {
      if (tick?.consultationId && activeConsultationIdRef.current && tick.consultationId !== activeConsultationIdRef.current) return;
      if (tick?.billingMode === "MUHURAT_INCLUDED_CONSULTATION") {
        if (typeof tick.remainingSeconds === "number") {
          setRemainingSeconds(Number(tick.remainingSeconds));
        }
        return;
      }
      if (typeof tick?.walletBalance === "number" || typeof tick?.remainingBalance === "number") {
        const bal = Number(tick.walletBalance ?? tick.remainingBalance);
        setLiveBalance(bal);
        setRemainingSeconds(
          typeof tick.remainingSeconds === "number"
            ? tick.remainingSeconds
            : Math.max(0, Math.floor((bal / Math.max(1, ratePerMin)) * 60))
        );
      }
    };

    const handleWalletUpdated = (payload: any) => {
      if (typeof payload?.balance === "number") {
        const bal = Number(payload.balance);
        setLiveBalance(bal);
        setRemainingSeconds(Math.max(0, Math.floor((bal / Math.max(1, ratePerMin)) * 60)));
      }
    };

    const handleLowBalanceWarning = (payload: any) => {
      if (payload?.consultationId && activeConsultationIdRef.current && payload.consultationId !== activeConsultationIdRef.current) return;
      if (typeof payload?.walletBalance === "number") setLiveBalance(Number(payload.walletBalance));
      if (typeof payload?.remainingSeconds === "number") setRemainingSeconds(Number(payload.remainingSeconds));
      setLowBalanceWarningText(payload?.message || "Low wallet balance — recharge soon to avoid interruption.");
    };

    const handleRechargeRequired = (payload: any) => {
      if (payload?.consultationId && activeConsultationIdRef.current && payload.consultationId !== activeConsultationIdRef.current) return;
      if (typeof payload?.walletBalance === "number") setLiveBalance(Number(payload.walletBalance));
      if (typeof payload?.remainingSeconds === "number") setRemainingSeconds(Number(payload.remainingSeconds));
      if (payload?.reason === "insufficient_balance_grace") {
        setBillingPaused(true);
        setIsMandatoryGrace(true);
        if (typeof payload?.graceSeconds === "number") setGraceSecondsRemaining(Number(payload.graceSeconds));
      }
      setShowRechargePanel(true);
    };

    const handleRechargePaused = (payload: any) => {
      if (payload?.consultationId && activeConsultationIdRef.current && payload.consultationId !== activeConsultationIdRef.current) return;
      setBillingPaused(true);
      if (payload?.reason === "insufficient_balance_grace") setIsMandatoryGrace(true);
      if (typeof payload?.graceSeconds === "number") setGraceSecondsRemaining(Number(payload.graceSeconds));
      if (typeof payload?.walletBalance === "number") setLiveBalance(Number(payload.walletBalance));
      if (typeof payload?.remainingSeconds === "number") setRemainingSeconds(Number(payload.remainingSeconds));
    };

    const handleRechargeCompleted = (payload: any) => {
      if (payload?.consultationId && activeConsultationIdRef.current && payload.consultationId !== activeConsultationIdRef.current) return;
      setBillingPaused(false);
      setIsMandatoryGrace(false);
      setGraceSecondsRemaining(null);
      setLowBalanceWarningText(null);
      setHasDismissedAutoPanel(false);
      if (typeof payload?.walletBalance === "number") {
        setLiveBalance(Number(payload.walletBalance));
      }
      if (typeof payload?.remainingSeconds === "number") {
        setRemainingSeconds(Number(payload.remainingSeconds));
      }
      setShowRechargePanel(false);
    };

    const handleInsufficientEnded = (payload: any) => {
      if (payload?.consultationId && activeConsultationIdRef.current && payload.consultationId !== activeConsultationIdRef.current) return;
      terminateCallLocally();
      setCallError(payload?.message || "Call ended because wallet balance remained insufficient after the grace period.");
    };

    const handleSocketReconnect = () => {
      if (isCallEndedRef.current) return;
      if (activeConsultationIdRef.current) {
        joinConsultation(activeConsultationIdRef.current);
      }
    };

    socket.on("connect", handleSocketReconnect);
    socket.on("call_accept", handlePeerAccepted);
    socket.on("call_accepted", handlePeerAccepted);
    socket.on("call_ready", handlePeerAccepted);
    socket.on("consultation_accepted", handlePeerAccepted);
    socket.on("consultation_started", handlePeerAccepted);
    socket.on("call_queued", handleCallQueued);
    socket.on("call_missed", handleCallMissed);
    socket.on("consultation_tick", handleConsultationTick);
    socket.on("wallet_updated", handleWalletUpdated);
    socket.on("wallet_low_balance_warning", handleLowBalanceWarning);
    socket.on("wallet_recharge_required", handleRechargeRequired);
    socket.on("consultation_recharge_paused", handleRechargePaused);
    socket.on("consultation_recharge_completed", handleRechargeCompleted);
    socket.on("consultation_recharge_resumed", handleRechargeCompleted);
    socket.on("insufficient_balance", handleInsufficientEnded);
    socket.on("call_end", handleCallEnded);
    socket.on("call_ended", handleCallEnded);
    socket.on("call_reject", handleCallEnded);
    socket.on("call_rejected", handleCallEnded);
    socket.on("consultation_ended", handleCallEnded);
    socket.on("consultation_cancelled", handleCallEnded);

    return () => {
      isCleanedUp = true;
      peerReadyRef.current = false;
      if (syncTimerRef.current) {
        clearInterval(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      stopRecorderCleanup();
      if (webrtcClientRef.current) {
        webrtcClientRef.current.dispose();
        webrtcClientRef.current = null;
      }
      releaseMediaElements();
      socket.off("connect", handleSocketReconnect);
      socket.off("call_accept", handlePeerAccepted);
      socket.off("call_accepted", handlePeerAccepted);
      socket.off("call_ready", handlePeerAccepted);
      socket.off("consultation_accepted", handlePeerAccepted);
      socket.off("consultation_started", handlePeerAccepted);
      socket.off("call_queued", handleCallQueued);
      socket.off("call_missed", handleCallMissed);
      socket.off("consultation_tick", handleConsultationTick);
      socket.off("wallet_updated", handleWalletUpdated);
      socket.off("wallet_low_balance_warning", handleLowBalanceWarning);
      socket.off("wallet_recharge_required", handleRechargeRequired);
      socket.off("consultation_recharge_paused", handleRechargePaused);
      socket.off("consultation_recharge_completed", handleRechargeCompleted);
      socket.off("consultation_recharge_resumed", handleRechargeCompleted);
      socket.off("insufficient_balance", handleInsufficientEnded);
      socket.off("call_end", handleCallEnded);
      socket.off("call_ended", handleCallEnded);
      socket.off("call_reject", handleCallEnded);
      socket.off("call_rejected", handleCallEnded);
      socket.off("consultation_ended", handleCallEnded);
      socket.off("consultation_cancelled", handleCallEnded);
    };
  }, [targetId, socket, isCaller, isIncoming, isVideo, callType, user?.id, joinConsultation, sendCallInvite, sessionParam, retryTick]);

  useEffect(() => {
    if (!audioPlayBlocked) return;
    const handleGesture = () => {
      unlockCallAudio();
      unlockRemoteAudio();
    };
    window.addEventListener("pointerdown", handleGesture, { passive: true });
    return () => window.removeEventListener("pointerdown", handleGesture);
  });

  // Play outgoing telephone ringback and enforce 45s no-answer timeout
  useEffect(() => {
    if (isIncoming || callState !== "Ringing") {
      stopCallRing();
      return;
    }
    startOutgoingRing();
    const timeoutId = setTimeout(() => {
      if (isCallEndedRef.current || isQueuedRef.current) return;
      const consId = activeConsultationIdRef.current;
      stopCallRing();
      if (consId && socket) {
        socket.emit("call_timeout", {
          consultationId: consId,
          sessionId: sessionParam || `cses_${consId}`,
          reason: "no_answer_timeout",
        });
      }
      isCallEndedRef.current = true;
      setCallError(
        "Astrologer did not answer after 45 seconds. Zero balance was deducted. Request a callback or pick another online astrologer."
      );
      setCallState("Ended");
    }, 45000);

    return () => {
      clearTimeout(timeoutId);
      stopCallRing();
    };
  }, [isIncoming, callState, socket, sessionParam]);

  // Cancel active ringing/connecting call if user presses browser Back or closes tab before answer
  useEffect(() => {
    if (isIncoming || isCallEndedRef.current || (callState !== "Ringing" && callState !== "Connecting")) return;

    const handleAbandonCall = () => {
      if (isCallEndedRef.current) return;
      const consId = activeConsultationIdRef.current;
      if (!consId) return;
      isCallEndedRef.current = true;
      stopCallRing();
      endCall({
        consultationId: consId,
        sessionId: `cses_${consId}`,
        durationSeconds: 0,
      });
      consultationsService.end(consId, { durationSeconds: 0 }).catch(() => {});
    };

    window.addEventListener("popstate", handleAbandonCall);
    window.addEventListener("pagehide", handleAbandonCall);
    return () => {
      window.removeEventListener("popstate", handleAbandonCall);
      window.removeEventListener("pagehide", handleAbandonCall);
    };
  }, [isIncoming, callState, endCall]);

  // Live Timer when Connected (pauses cleanly when customer is in payment recharge grace)
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    if (callState === "Connected") {
      timer = setInterval(() => {
        if (!billingPaused) {
          setCallDuration((prev) => prev + 1);
          setRemainingSeconds((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
        }
        setGraceSecondsRemaining((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [callState, billingPaused]);

  // Load initial wallet balance, packages, and sync authoritative billing status every 10s
  useEffect(() => {
    walletService
      .getPackagesWithConfig()
      .then(({ packages, config }) => {
        if (packages.length > 0) setRechargePackages(packages);
        if (config) {
          setThresholdConfig({
            lowBalanceWarningSeconds: config.lowBalanceWarningSeconds,
            rechargeTriggerSeconds: config.rechargeTriggerSeconds,
            paymentGraceSeconds: config.paymentGraceSeconds,
          });
        }
      })
      .catch(() => {});

    walletService
      .getWallet()
      .then((w) => {
        if (w?.balance !== undefined) {
          const bal = Number(w.balance);
          setLiveBalance(bal);
          setRemainingSeconds(Math.max(0, Math.floor((bal / Math.max(1, ratePerMin)) * 60)));
        }
      })
      .catch(() => {});
  }, [ratePerMin]);

  useEffect(() => {
    const consId = consultation?.id;
    if (!consId || callState === "Ended") return;

    const syncStatus = async () => {
      try {
        const s = await consultationsService.getBillingStatus(consId);
        if (!s) return;
        if (typeof s.walletBalance === "number") setLiveBalance(s.walletBalance);
        if (typeof s.remainingSeconds === "number") setRemainingSeconds(s.remainingSeconds);
        if (s.packages?.length > 0) setRechargePackages(s.packages);
        if (s.lowBalanceWarningSeconds) {
          setThresholdConfig({
            lowBalanceWarningSeconds: s.lowBalanceWarningSeconds,
            rechargeTriggerSeconds: s.rechargeTriggerSeconds,
            paymentGraceSeconds: s.paymentGraceSeconds,
          });
        }
        setBillingPaused(Boolean(s.isPaused));
        if (typeof s.graceRemainingSeconds === "number") {
          setGraceSecondsRemaining(s.graceRemainingSeconds);
        }
        if (s.billingMode === "MUHURAT_INCLUDED_CONSULTATION") {
          setShowRechargePanel(false);
          setLowBalanceWarningText(null);
          return;
        }
        if (s.stage === "RECHARGE_REQUIRED" && !hasDismissedAutoPanel) {
          setShowRechargePanel(true);
        } else if (s.stage === "LOW_BALANCE_WARNING") {
          setLowBalanceWarningText("Low balance — recharge anytime without ending your call.");
        } else if (s.stage === "OK") {
          setLowBalanceWarningText(null);
        }
      } catch {
        // ignore transient sync error
      }
    };

    syncStatus();
    const interval = setInterval(syncStatus, 10000);
    return () => clearInterval(interval);
  }, [consultation?.id, callState, hasDismissedAutoPanel]);

  // Proactive Stage 1 / Stage 2 client threshold detection from live countdown
  useEffect(() => {
    if (isIncludedMuhuratCall) return;
    if (callState !== "Connected" || remainingSeconds === null) return;
    if (remainingSeconds <= thresholdConfig.rechargeTriggerSeconds) {
      if (!hasDismissedAutoPanel) setShowRechargePanel(true);
    } else if (remainingSeconds <= thresholdConfig.lowBalanceWarningSeconds) {
      setLowBalanceWarningText(
        `Low balance: ${formatCountdownMmSs(remainingSeconds)} remaining`
      );
    } else {
      setLowBalanceWarningText(null);
    }
  }, [callState, remainingSeconds, thresholdConfig, hasDismissedAutoPanel]);

  const handleEndCall = async () => {
    if (isCallEndedRef.current && callState === "Ended") {
      router.push("/astrologers");
      return;
    }
    isCallEndedRef.current = true;
    stopCallRing();
    if (syncTimerRef.current) {
      clearInterval(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    setCallState("Ended");

    const consId = consultation?.id || activeConsultationIdRef.current;
    if (consId) {
      // Emit socket cancellation/end immediately so astrologer incoming modal stops ringing at once
      endCall({
        consultationId: consId,
        sessionId: `cses_${consId}`,
        durationSeconds: callDuration,
      });
    }

    let audioBase64 = "";
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
        if (recordedChunksRef.current.length > 0) {
          const audioBlob = new Blob(recordedChunksRef.current, { type: "audio/webm" });
          audioBase64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve((reader.result as string) || "");
            reader.onerror = () => resolve("");
            reader.readAsDataURL(audioBlob);
          });
        }
      } catch (recErr) {
        console.warn("Call recording processing notice:", recErr);
      }
    }
    stopRecorderCleanup();
    recordedChunksRef.current = [];

    if (webrtcClientRef.current) {
      webrtcClientRef.current.dispose();
      webrtcClientRef.current = null;
    }
    releaseMediaElements();

    if (consId) {
      try {
        await consultationsService.end(consId, {
          durationSeconds: callDuration,
          audioBase64: audioBase64 || undefined,
        });
      } catch (err) {
        console.error("Error ending call:", err);
      }
    }
    router.push("/astrologers");
  };

  const toggleMute = () => {
    if (webrtcClientRef.current) {
      webrtcClientRef.current.toggleAudio(isMuted);
      setIsMuted(!isMuted);
    }
  };

  const toggleVideo = () => {
    if (webrtcClientRef.current) {
      webrtcClientRef.current.toggleVideo(!isVideoEnabled);
      setIsVideoEnabled(!isVideoEnabled);
    }
  };

  const toggleSpeaker = () => {
    const nextState = !isSpeakerOn;
    setIsSpeakerOn(nextState);
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = isVideo ? true : !nextState;
      remoteAudioRef.current.volume = 1.0;
      if (nextState) {
        remoteAudioRef.current.play().then(() => setAudioPlayBlocked(false)).catch(() => {});
      }
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = !nextState;
      remoteVideoRef.current.volume = 1.0;
      if (nextState) {
        remoteVideoRef.current.play().then(() => setAudioPlayBlocked(false)).catch(() => {});
      }
    }
  };

  const minutes = Math.floor(callDuration / 60);
  const seconds = callDuration % 60;
  const formattedTime =
    callState === "Connected"
      ? `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      : callState;
  const currentCost = callState === "Connected"
    ? ((Math.max(0, callDuration) / 60) * ratePerMin).toFixed(2)
    : "0.00";

  return (
    <div className="fixed inset-0 z-50 bg-[#09090B] text-white flex flex-col items-center justify-between p-6">
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Video Streams if video call */}
      {isVideo && (
        <div className="absolute inset-0 z-0 overflow-hidden">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
          <div className="absolute top-6 right-6 w-28 h-36 rounded-2xl overflow-hidden border-2 border-white/20 shadow-2xl z-10 bg-black">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover scale-x-[-1]"
            />
          </div>
        </div>
      )}

      {/* Top Bar */}
      <div className="relative z-10 w-full max-w-md flex items-center justify-between py-2 text-white/60 text-xs">
        <span>Vedic {isVideo ? "Video" : "Audio"} Call</span>
        <span>End-to-End Encrypted</span>
      </div>

      {/* Middle: Error or Astrologer Info */}
      <div className="relative z-10 flex flex-col items-center text-center space-y-4 my-auto">
        {callError ? (() => {
          const lowerErr = callError.toLowerCase();
          const isPermissionIssue =
            lowerErr.includes("permission") ||
            lowerErr.includes("denied") ||
            lowerErr.includes("notallowed") ||
            lowerErr.includes("microphone") ||
            lowerErr.includes("https");
          const isAvailabilityIssue =
            lowerErr.includes("offline") ||
            lowerErr.includes("unreachable") ||
            lowerErr.includes("did not answer") ||
            lowerErr.includes("unavailable") ||
            lowerErr.includes("another");
          const callbackTargetAstroId = astrologer?.id || (isAvailabilityIssue && !isCaller ? targetId : "");

          return (
          <div className="max-w-sm bg-slate-900 border border-rose-500/40 rounded-2xl p-5 space-y-3">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
            <h3 className="text-base font-bold text-white">
              {isPermissionIssue
                ? "Microphone Permission Needed"
                : isAvailabilityIssue
                ? "Astrologer Currently Unavailable"
                : "Unable to Connect Call"}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">{callError}</p>
            {isPermissionIssue ? (
              <div className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-left space-y-1">
                <p className="font-bold text-amber-300">How to allow Microphone on Chrome:</p>
                <p>1. Tap the <strong>Settings / Lock icon</strong> next to <strong>astrowave.it.com</strong> at the top.</p>
                <p>2. Open <strong>Permissions</strong> and set <strong>Microphone</strong> {isVideo ? "& Camera " : ""}to <strong>Allow</strong>.</p>
                <p>3. Tap <strong>Allow Mic &amp; Retry</strong> below.</p>
              </div>
            ) : null}
            <div className="flex flex-col gap-2 pt-1">
              {isPermissionIssue && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: isVideo });
                      stream.getTracks().forEach((t) => t.stop());
                      isCallEndedRef.current = false;
                      setCallError(null);
                      setCallState("Ringing");
                      setRetryTick((n) => n + 1);
                    } catch (permErr: any) {
                      setCallError(permErr?.message || "Permission still blocked. Please allow Microphone in browser site settings.");
                    }
                  }}
                  className="w-full px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Allow Mic &amp; Retry</span>
                </button>
              )}
              {isAvailabilityIssue && callbackTargetAstroId && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await consultationsService.requestCallback({
                        astrologerId: callbackTargetAstroId,
                        consultationType: isVideo ? "video" : "call",
                      });
                      setCallError("Callback requested! This astrologer has been notified to call you back when online.");
                    } catch (cbErr: any) {
                      setCallError(cbErr?.message || "Could not send callback request right now.");
                    }
                  }}
                  className="w-full px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Request Callback When Online</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => router.push("/astrologers")}
                className="w-full px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Choose Another Astrologer
              </button>
            </div>
          </div>
          );
        })() : (
          <>
            {!isVideo && (
              <div className="relative">
                <div className="w-36 h-36 rounded-full bg-[#FEF3C7] border-4 border-[#FDE68A] overflow-hidden flex items-center justify-center text-5xl font-bold text-[#B45309] shadow-2xl">
                  {astrologer?.avatar_url ? (
                    <img
                      src={astrologer.avatar_url}
                      alt={astrologerName}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const target = e.currentTarget;
                        target.onerror = null;
                        target.style.display = "none";
                        const fallback = target.parentElement?.querySelector(".astro-call-fallback");
                        if (fallback) (fallback as HTMLElement).style.display = "flex";
                      }}
                    />
                  ) : null}
                  <span
                    className={`w-full h-full items-center justify-center font-bold text-5xl text-[#B45309] astro-call-fallback ${
                      astrologer?.avatar_url ? "hidden" : "flex"
                    }`}
                  >
                    {astrologerName.slice(0, 2).toUpperCase()}
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                {astrologerName}
              </h2>
              <p
                className={`text-base font-semibold ${
                  callState === "Connected" ? "text-[#10B981]" : "text-white/70"
                }`}
              >
                {formattedTime}
              </p>

              {callState === "Connected" && (
                <div className="pt-2 space-y-2 flex flex-col items-center">
                  {isIncludedMuhuratCall ? (
                    <>
                      <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold">
                        🎁 Included 5-Min Muhurat Call • Free (₹0 wallet)
                      </span>
                      <div className="space-y-0.5">
                        <p className="text-2xl font-extrabold text-[#F7C93E] tracking-wider">
                          {formatCountdownMmSs(remainingSeconds ?? initialIncludedRemaining)}
                        </p>
                        <p className="text-[11px] text-white/60">included time remaining</p>
                      </div>
                    </>
                  ) : (
                    <>
                      {graceSecondsRemaining !== null && billingPaused ? (
                        <p className="text-lg sm:text-xl font-extrabold text-amber-300 tracking-wide">
                          Call ending in {formatCountdownMmSs(graceSecondsRemaining)}
                        </p>
                      ) : remainingSeconds !== null ? (
                        <div className="space-y-0.5">
                          <p className="text-2xl font-extrabold text-white tracking-wider">
                            {formatCountdownMmSs(remainingSeconds)}
                          </p>
                          <p className="text-[11px] text-white/60">time remaining</p>
                        </div>
                      ) : null}

                      <p className="text-xs font-bold text-[#FBBF24]">
                        Cost: ₹{currentCost} (₹{ratePerMin}/min)
                        {billingPaused ? " • Billing Paused" : ""}
                      </p>

                      {lowBalanceWarningText && !showRechargePanel && (
                        <p className="text-[11px] font-semibold text-amber-300 bg-amber-500/15 border border-amber-400/30 rounded-full px-3 py-0.5">
                          {lowBalanceWarningText}
                        </p>
                      )}

                      {!showRechargePanel && (
                        <button
                          type="button"
                          onClick={() => {
                            setHasDismissedAutoPanel(false);
                            setShowRechargePanel(true);
                          }}
                          className="px-4 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/60 text-white text-xs font-bold transition-all cursor-pointer"
                        >
                          Recharge Now
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              {callState !== "Connected" && iceStatus === "checking" && (
                <p className="text-xs text-amber-300 pt-0.5">
                  Establishing encrypted audio path...
                </p>
              )}

              {audioPlayBlocked && callState !== "Ended" && (
                <button
                  type="button"
                  onClick={unlockRemoteAudio}
                  className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shadow-lg animate-pulse cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Tap Here to Hear Voice</span>
                </button>
              )}

              {callState === "Queued" && (
                <div className="mt-4 max-w-sm mx-auto rounded-2xl bg-amber-500/10 border border-amber-400/40 p-4 space-y-3 text-center">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-[11px] uppercase tracking-wider">
                    ⏳ In Waiting Queue &bull; Position #{queuePosition}
                  </div>
                  <p className="text-xs text-amber-100 leading-relaxed">
                    <strong>{astrologerName}</strong> is currently in another call. Stay here or browse AstroWave — you will receive a <strong>return call</strong> automatically as soon as they finish.
                  </p>
                  <p className="text-[11px] text-emerald-300 font-semibold">
                    No balance is deducted while waiting in queue.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => router.push("/astrologers")}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Browse While Waiting
                    </button>
                    <button
                      type="button"
                      onClick={handleEndCall}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs cursor-pointer"
                    >
                      Leave Queue
                    </button>
                  </div>
                </div>
              )}

              {callState === "Ended" && (
                <div className="pt-4">
                  <button
                    type="button"
                    onClick={() => router.push("/astrologers")}
                    className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-lg cursor-pointer"
                  >
                    Back to Astrologers
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* In-Call Floating Recharge Panel (Matching WhatsApp Video Reference) */}
      {!isIncludedMuhuratCall && showRechargePanel && callState === "Connected" && consultation?.id && (
        <div className="relative z-20 w-full max-w-md mb-4 px-1 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <InSessionRechargePanel
            consultationId={consultation.id}
            variant="call"
            ratePerMinute={ratePerMin}
            walletBalance={liveBalance}
            remainingSeconds={remainingSeconds ?? 0}
            graceSecondsRemaining={graceSecondsRemaining}
            isMandatoryGrace={isMandatoryGrace}
            user={user}
            packages={rechargePackages}
            onClose={() => {
              setHasDismissedAutoPanel(true);
              setShowRechargePanel(false);
            }}
            onSuccess={({ newBalance, remainingSeconds: nextRem }) => {
              setLiveBalance(newBalance);
              setRemainingSeconds(nextRem);
              setBillingPaused(false);
              setIsMandatoryGrace(false);
              setGraceSecondsRemaining(null);
              setLowBalanceWarningText(null);
              setHasDismissedAutoPanel(false);
              setShowRechargePanel(false);
            }}
            onNavigateWallet={() => {
              router.push(`/wallet?returnTo=${encodeURIComponent(`/call/${targetId}?type=${isVideo ? "video" : "call"}`)}`);
            }}
          />
        </div>
      )}

      {/* Bottom Controls Bar */}
      {callState !== "Ended" && callState !== "Queued" && (
      <div className="relative z-10 w-full max-w-md pb-6 flex items-center justify-around">
        <button
          type="button"
          onClick={toggleMute}
          className={`w-14 h-14 rounded-full flex items-center justify-center text-xl transition-all shadow-lg ${
            isMuted ? "bg-white text-slate-900" : "bg-white/10 hover:bg-white/20 text-white"
          }`}
        >
          {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>

        {isVideo && (
          <button
            type="button"
            onClick={toggleVideo}
            className={`w-14 h-14 rounded-full flex items-center justify-center text-xl transition-all shadow-lg ${
              !isVideoEnabled ? "bg-white text-slate-900" : "bg-white/10 hover:bg-white/20 text-white"
            }`}
          >
            {!isVideoEnabled ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
          </button>
        )}

        <button
          type="button"
          onClick={handleEndCall}
          className="w-18 h-18 rounded-full bg-[#EF4444] hover:bg-red-600 text-white flex items-center justify-center shadow-2xl transition-transform active:scale-95"
        >
          <X className="w-9 h-9 stroke-[2.5]" />
        </button>

        <button
          type="button"
          onClick={toggleSpeaker}
          className={`w-14 h-14 rounded-full flex items-center justify-center text-xl transition-all shadow-lg ${
            !isSpeakerOn ? "bg-white text-slate-900" : "bg-white/10 hover:bg-white/20 text-white"
          }`}
        >
          {isSpeakerOn ? <Volume2 className="w-6 h-6" /> : <VolumeX className="w-6 h-6" />}
        </button>
      </div>
      )}
    </div>
  );
}

export default function CallScreenPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#09090B] flex items-center justify-center text-white text-xs">Loading call...</div>}>
      <CallScreenContent targetId={resolvedParams.id} />
    </Suspense>
  );
}
