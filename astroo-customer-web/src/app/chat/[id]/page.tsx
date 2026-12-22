"use client";

import React, { useEffect, useState, useRef, use } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { astrologersService } from "@/services/astrologers";
import { consultationsService } from "@/services/consultations";
import { RechargePackageOption, walletService } from "@/services/wallet";
import { useSocket } from "@/context/SocketContext";
import { useAuth } from "@/context/AuthContext";
import { Astrologer, Consultation } from "@/lib/types";
import { compressChatPhoto, resolveChatMediaUrl } from "@/lib/chat-media";
import InSessionRechargePanel, { formatCountdownMmSs } from "@/components/InSessionRechargePanel";
import {
  ArrowLeft,
  Phone,
  Send,
  Loader2,
  AlertCircle,
  Clock,
  ArrowDown,
  Camera,
  Image as ImageIcon,
  X,
  ZoomIn,
  Video,
  Wallet as WalletIcon,
} from "lucide-react";

interface LocalChatMessage {
  id: string;
  text: string;
  mediaUrl?: string;
  messageType?: string;
  metadata?: Record<string, any> | null;
  isFromUser: boolean;
  timestamp: string;
  status: "SENDING" | "SENT" | "FAILED";
  isSystem?: boolean;
}

export default function ChatScreenPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const explicitConsultationId = searchParams.get("consultationId");
  const isHistoryViewMode = searchParams.get("mode") === "history";
  const resolvedParams = use(params);
  const astrologerId = resolvedParams.id;

  const { user } = useAuth();
  const { socket, isConnected, walletBalance: socketWalletBalance } = useSocket();

  const [astrologer, setAstrologer] = useState<Astrologer | null>(null);
  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [messages, setMessages] = useState<LocalChatMessage[]>([]);
  const [messageText, setMessageText] = useState("");
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [selectedImageModal, setSelectedImageModal] = useState<string | null>(null);
  const [sessionDuration, setSessionDuration] = useState(0);
  const [hasAstrologerJoined, setHasAstrologerJoined] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [liveBalance, setLiveBalance] = useState<number | null>(null);
  const [lowBalanceNotice, setLowBalanceNotice] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [graceSecondsRemaining, setGraceSecondsRemaining] = useState<number | null>(null);
  const [billingPaused, setBillingPaused] = useState(false);
  const [isMandatoryGrace, setIsMandatoryGrace] = useState(false);
  const [showRechargePanel, setShowRechargePanel] = useState(false);
  const [hasDismissedAutoPanel, setHasDismissedAutoPanel] = useState(false);
  const [isChatExpired, setIsChatExpired] = useState(false);
  const [rechargePackages, setRechargePackages] = useState<RechargePackageOption[]>([]);
  const [thresholdConfig, setThresholdConfig] = useState({
    lowBalanceWarningSeconds: 120,
    rechargeTriggerSeconds: 60,
    paymentGraceSeconds: 120,
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const hasEndedRef = useRef<boolean>(false);
  const preserveSessionOnNavigateRef = useRef<boolean>(false);
  const activeConsIdRef = useRef<string | null>(null);
  const joinedRef = useRef<boolean>(false);
  const durationRef = useRef<number>(0);
  const sentPendingPalmRef = useRef<boolean>(false);

  activeConsIdRef.current = consultation?.id || null;
  joinedRef.current = hasAstrologerJoined;
  durationRef.current = sessionDuration;

  const ratePerMin = astrologer?.per_minute_rate || 25;
  const astrologerName = astrologer?.display_name || "Astrologer";

  // Session Duration Timer (CRITICAL: runs ONLY when astrologer joined AND billing is not paused for payment)
  useEffect(() => {
    if (consultation?.id && consultation?.state === "ACTIVE" && hasAstrologerJoined && !isChatExpired) {
      const timer = setInterval(() => {
        if (!billingPaused) {
          setSessionDuration((prev) => prev + 1);
          setRemainingSeconds((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
        }
        setGraceSecondsRemaining((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [consultation?.id, consultation?.state, hasAstrologerJoined, billingPaused, isChatExpired]);

  useEffect(() => {
    initializeChat();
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
  }, [astrologerId]);

  useEffect(() => {
    if (typeof socketWalletBalance === "number") {
      setLiveBalance(socketWalletBalance);
      setRemainingSeconds(Math.max(0, Math.floor((socketWalletBalance / Math.max(1, ratePerMin)) * 60)));
    }
  }, [socketWalletBalance, ratePerMin]);

  // Sync authoritative consultation billing status every 10s
  useEffect(() => {
    if (!consultation?.id || hasEndedRef.current || isChatExpired) return;
    const syncBilling = async () => {
      try {
        const s = await consultationsService.getBillingStatus(consultation.id);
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
        if (s.stage === "RECHARGE_REQUIRED" && !hasDismissedAutoPanel && hasAstrologerJoined) {
          setShowRechargePanel(true);
        } else if (s.stage === "LOW_BALANCE_WARNING" && hasAstrologerJoined) {
          setLowBalanceNotice(`Low wallet balance: approx. ${formatCountdownMmSs(s.remainingSeconds)} left`);
        } else if (s.stage === "OK") {
          setLowBalanceNotice(null);
        }
      } catch {
        // ignore transient sync error
      }
    };
    syncBilling();
    const interval = setInterval(syncBilling, 10000);
    return () => clearInterval(interval);
  }, [consultation?.id, hasAstrologerJoined, hasDismissedAutoPanel, isChatExpired]);

  // Proactive Stage 1 / Stage 2 client threshold checks
  useEffect(() => {
    if (!hasAstrologerJoined || isChatExpired || remainingSeconds === null) return;
    if (remainingSeconds <= thresholdConfig.rechargeTriggerSeconds) {
      if (!hasDismissedAutoPanel) setShowRechargePanel(true);
    } else if (remainingSeconds <= thresholdConfig.lowBalanceWarningSeconds) {
      setLowBalanceNotice(`Low wallet balance: ${formatCountdownMmSs(remainingSeconds)} remaining`);
    } else {
      setLowBalanceNotice(null);
    }
  }, [hasAstrologerJoined, isChatExpired, remainingSeconds, thresholdConfig, hasDismissedAutoPanel]);

  const handleOpenInChatRecharge = () => {
    setHasDismissedAutoPanel(false);
    setShowRechargePanel(true);
  };

  const handleGoToRecharge = () => {
    preserveSessionOnNavigateRef.current = true;
    const returnTo = encodeURIComponent(`/chat/${astrologerId}`);
    router.push(`/wallet?returnTo=${returnTo}`);
  };

  // Auto-send palm photo queued from /palm-reading once consultation is ready
  useEffect(() => {
    if (isLoading || !consultation?.id || sentPendingPalmRef.current) return;
    if (typeof window === "undefined") return;
    const queuedPhoto = sessionStorage.getItem("astrowave_pending_palm_photo");
    if (!queuedPhoto) return;

    sentPendingPalmRef.current = true;
    const queuedHand = sessionStorage.getItem("astrowave_pending_palm_hand");
    sessionStorage.removeItem("astrowave_pending_palm_photo");
    sessionStorage.removeItem("astrowave_pending_palm_hand");

    const handLabel = queuedHand === "left" ? "Left" : "Right";
    handleSendMessage(`📷 ${handLabel} Palm Photo for Hastrekha analysis`, queuedPhoto);
  }, [isLoading, consultation?.id]);

  const initializeChat = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // 1. Fetch Astrologer
      const astro = await astrologersService.getById(astrologerId);
      setAstrologer(astro);

      // Self-consultation client-side guard
      if (user && user.id === astrologerId) {
        setError("Cannot initiate consultation with yourself");
        setIsLoading(false);
        return;
      }

      // 2. Load existing consultation by ?consultationId= when viewing Muhurat result / chat history, otherwise request active chat
      const cons = explicitConsultationId
        ? await consultationsService.getById(explicitConsultationId)
        : await consultationsService.request({
            astrologer_id: astrologerId,
            type: "chat",
          });
      setConsultation(cons);

      if (cons?.state === "ENDED" || isHistoryViewMode) {
        setIsChatExpired(true);
      }

      const isJoined = Boolean(cons?.astrologer_joined_at);
      setHasAstrologerJoined(isJoined);
      if (isJoined && cons.astrologer_joined_at) {
        const elapsed = Math.max(0, Math.floor((Date.now() - new Date(cons.astrologer_joined_at).getTime()) / 1000));
        setSessionDuration(elapsed);
      } else {
        setSessionDuration(0);
      }

      // 3. Load Chat History if exists
      if (cons.id) {
        const history = await consultationsService.getMessages(cons.id);
        const deduplicatedRaw: any[] = [];
        for (const m of history || []) {
          const mAny = m as any;
          const isDup = deduplicatedRaw.some((existing) => {
            const exAny = existing as any;
            if (existing.id && m.id && existing.id === m.id) return true;
            if (exAny._id && mAny._id && exAny._id === mAny._id) return true;
            if (
              (existing.senderId || exAny.sender_id) === (m.senderId || mAny.sender_id) &&
              (existing.content || existing.text) === (m.content || m.text)
            ) {
              const diff = Math.abs(
                new Date(existing.createdAt || exAny.created_at || Date.now()).getTime() -
                new Date(m.createdAt || mAny.created_at || Date.now()).getTime()
              );
              if (diff < 3000) return true;
            }
            return false;
          });
          if (!isDup) deduplicatedRaw.push(m);
        }

        const mapped: LocalChatMessage[] = deduplicatedRaw.map((m: any) => {
          const isSystemMsg =
            m.messageType === "system" ||
            m.message_type === "system" ||
            m.type === "system" ||
            m.senderRole === "system" ||
            m.sender === "system";
          const senderId = m.senderId || m.sender_id || m.sender;
          const isAstrologerSender =
            !isSystemMsg &&
            ((cons?.astrologer_id && senderId === cons.astrologer_id) ||
              m.senderRole === "astrologer" ||
              m.sender === "astrologer");
          const isFromMe =
            !isSystemMsg &&
            !isAstrologerSender &&
            Boolean(
              (user?.id && senderId === user.id) ||
              (cons?.user_id && senderId === cons.user_id) ||
              m.senderRole === "customer" ||
              m.sender === "customer"
            );
          return {
            id: m.id || m._id || String(Date.now()),
            text: m.content || m.text || "",
            mediaUrl: resolveChatMediaUrl(m.mediaUrl || m.media_url),
            messageType: m.messageType || m.message_type || (m.mediaUrl || m.media_url ? "image" : "text"),
            metadata: m.metadata || null,
            isFromUser: isFromMe,
            isSystem: isSystemMsg,
            timestamp: m.createdAt || m.timestamp || new Date().toISOString(),
            status: "SENT",
          };
        });
        setMessages(mapped);
      }
    } catch (err: any) {
      if (err.message?.includes("consultation with yourself")) {
        console.warn("Self-consultation guard:", err.message);
      } else {
        console.error("Chat init error:", err);
      }
      setError(err.message || "Failed to establish consultation chat.");
    } finally {
      setIsLoading(false);
    }
  };

  // Socket.IO message listening (ChatScreen.kt line 200)
  useEffect(() => {
    if (!socket || !consultation?.id) return;

    const joinRoom = () => {
      socket.emit("join_consultation", { consultationId: consultation.id });
    };
    joinRoom();
    socket.on("connect", joinRoom);

    const handleNewMessage = (payload: any) => {
      if (
        payload.text?.startsWith("STATUS:") ||
        payload.sender === "system" ||
        payload.senderRole === "system" ||
        payload.messageType === "system" ||
        payload.type === "system"
      ) {
        const rawText = payload.content || payload.text || "";
        const isEnd = rawText.includes("ended") || rawText.includes("left");
        const statusText = rawText && !rawText.startsWith("STATUS:")
          ? rawText
          : isEnd
          ? `${astrologerName} left the consultation. Consultation ended.`
          : `${astrologerName} joined the consultation`;

        setMessages((prev) => {
          const msgId = payload.id || payload._id || `sys_${Date.now()}`;
          if (prev.some((m) => m.id === msgId || (m.isSystem && m.text === statusText))) return prev;
          return [
            ...prev,
            {
              id: msgId,
              text: statusText,
              isFromUser: false,
              timestamp: payload.createdAt || payload.timestamp || new Date().toISOString(),
              status: "SENT",
              isSystem: true,
            },
          ];
        });
        return;
      }

      const senderId = payload.senderId || payload.sender_id || payload.sender;
      const isAstrologerSender =
        (consultation?.astrologer_id && senderId === consultation.astrologer_id) ||
        payload.senderRole === "astrologer" ||
        payload.sender === "astrologer";
      const isFromMe =
        !isAstrologerSender &&
        Boolean(
          (user?.id && senderId === user.id) ||
          (consultation?.user_id && senderId === consultation.user_id) ||
          payload.senderRole === "customer" ||
          payload.sender === "customer"
        );

      setMessages((prev) => {
        const payloadId = payload.id || payload._id;
        if (payloadId && prev.some((m) => m.id === payloadId)) {
          return prev;
        }
        if (isFromMe) {
          const optIndex = prev.findIndex(
            (m) =>
              (m.status === "SENDING" || m.id === payloadId || m.id?.startsWith("client_")) &&
              m.text === (payload.text || payload.content)
          );
          if (optIndex !== -1) {
            const next = [...prev];
            next[optIndex] = {
              ...next[optIndex],
              id: payloadId || next[optIndex].id,
              mediaUrl: resolveChatMediaUrl(payload.mediaUrl || payload.media_url) || next[optIndex].mediaUrl,
              status: "SENT",
              timestamp: payload.timestamp || payload.createdAt || next[optIndex].timestamp,
            };
            return next;
          }
        }

        // Deduplicate against recent message from same participant
        const resolvedIncomingMedia = resolveChatMediaUrl(payload.mediaUrl || payload.media_url) || "";
        const isDup = prev.some((m) => {
          if (
            m.isFromUser === isFromMe &&
            m.text?.trim() === (payload.text || payload.content)?.trim() &&
            (resolveChatMediaUrl(m.mediaUrl) || "") === resolvedIncomingMedia
          ) {
            const diff = Math.abs(
              new Date(m.timestamp || Date.now()).getTime() -
              new Date(payload.timestamp || payload.createdAt || Date.now()).getTime()
            );
            if (diff < 4000) return true;
          }
          return false;
        });
        if (isDup) return prev;

        return [
          ...prev,
          {
            id: payloadId || `msg_${Date.now()}`,
            text: payload.text || payload.content || (payload.mediaUrl || payload.media_url ? "📷 Palm Photo" : ""),
            mediaUrl: resolvedIncomingMedia || undefined,
            messageType: payload.messageType || payload.message_type || (payload.mediaUrl || payload.media_url ? "image" : "text"),
            metadata: payload.metadata || null,
            isFromUser: isFromMe,
            timestamp: payload.timestamp || payload.createdAt || new Date().toISOString(),
            status: "SENT",
          },
        ];
      });
    };

    const handleConsultationEnded = (payload?: any) => {
      if (payload?.consultationId && payload.consultationId !== consultation.id) return;
      hasEndedRef.current = true;
      if (payload?.reason === "insufficient_balance") {
        setIsChatExpired(true);
        setShowRechargePanel(false);
        setLowBalanceNotice(
          "Your wallet balance ran low and the chat session ended gracefully. Your messages are preserved below — recharge to continue in a new session."
        );
        return;
      }
      router.push("/astrologers");
    };

    const handleInsufficientBalance = (payload?: any) => {
      if (payload?.consultationId && payload.consultationId !== consultation.id) return;
      if (typeof payload?.walletBalance === "number") {
        setLiveBalance(Number(payload.walletBalance));
      }
      hasEndedRef.current = true;
      setIsChatExpired(true);
      setShowRechargePanel(false);
      setLowBalanceNotice(
        payload?.message ||
          "Insufficient wallet balance after grace period. Chat history is preserved below — recharge your wallet anytime."
      );
    };

    const handleLowBalanceWarning = (payload: any) => {
      if (payload?.consultationId && payload.consultationId !== consultation.id) return;
      if (typeof payload?.walletBalance === "number") setLiveBalance(Number(payload.walletBalance));
      if (typeof payload?.remainingSeconds === "number") setRemainingSeconds(Number(payload.remainingSeconds));
      setLowBalanceNotice(payload?.message || "Low wallet balance — recharge now to keep chatting.");
    };

    const handleRechargeRequired = (payload: any) => {
      if (payload?.consultationId && payload.consultationId !== consultation.id) return;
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
      if (payload?.consultationId && payload.consultationId !== consultation.id) return;
      setBillingPaused(true);
      if (payload?.reason === "insufficient_balance_grace") setIsMandatoryGrace(true);
      if (typeof payload?.graceSeconds === "number") setGraceSecondsRemaining(Number(payload.graceSeconds));
    };

    const handleRechargeCompleted = (payload: any) => {
      if (payload?.consultationId && payload.consultationId !== consultation.id) return;
      setBillingPaused(false);
      setIsMandatoryGrace(false);
      setGraceSecondsRemaining(null);
      setLowBalanceNotice(null);
      setHasDismissedAutoPanel(false);
      setShowRechargePanel(false);
      if (typeof payload?.walletBalance === "number") setLiveBalance(Number(payload.walletBalance));
      if (typeof payload?.remainingSeconds === "number") setRemainingSeconds(Number(payload.remainingSeconds));
    };

    socket.on("chat_message", handleNewMessage);
    socket.on("consultation_ended", handleConsultationEnded);
    socket.on("consultation_cancelled", handleConsultationEnded);
    socket.on("insufficient_balance", handleInsufficientBalance);
    socket.on("wallet_low_balance_warning", handleLowBalanceWarning);
    socket.on("wallet_recharge_required", handleRechargeRequired);
    socket.on("consultation_recharge_paused", handleRechargePaused);
    socket.on("consultation_recharge_completed", handleRechargeCompleted);
    socket.on("consultation_recharge_resumed", handleRechargeCompleted);

    const handleAstrologerJoined = (payload: any) => {
      if (
        payload.consultationId === consultation?.id ||
        payload.id === consultation?.id ||
        payload.astrologerId === astrologerId
      ) {
        setHasAstrologerJoined(true);
        setConsultation((prev) => (prev ? { ...prev, state: "ACTIVE", astrologer_joined_at: payload.astrologerJoinedAt || new Date().toISOString() } : prev));
        setAstrologer((prev) => (prev ? { ...prev, is_online: true } : prev));
        setSessionDuration(0);
        setMessages((prev) => [
          ...prev,
          {
            id: `sys_join_${Date.now()}`,
            text: `✨ ${astrologerName} joined the chat. Consultation and billing started!`,
            isFromUser: false,
            timestamp: new Date().toISOString(),
            status: "SENT",
            isSystem: true,
          },
        ]);
      }
    };

    const handleUserJoinedRoom = (payload: any) => {
      if (
        payload.consultationId === consultation?.id &&
        (payload.userRole === "astrologer" || payload.eventType === "astrologer_joined")
      ) {
        setHasAstrologerJoined(true);
        setConsultation((prev) => (prev ? { ...prev, state: "ACTIVE" } : prev));
        setAstrologer((prev) => (prev ? { ...prev, is_online: true } : prev));
      }
    };

    const handleConsultationStatus = (payload: any) => {
      if (payload.consultationId === consultation?.id) {
        if (payload.astrologerJoined) {
          setHasAstrologerJoined(true);
          setConsultation((prev) => (prev ? { ...prev, state: "ACTIVE" } : prev));
          if (payload.astrologerJoinedAt) {
            const elapsed = Math.max(0, Math.floor((Date.now() - new Date(payload.astrologerJoinedAt).getTime()) / 1000));
            setSessionDuration(elapsed);
          }
        }
      }
    };

    const handleConsultationStarted = (payload: any) => {
      if (
        payload.consultationId === consultation?.id ||
        payload.id === consultation?.id ||
        payload.astrologerId === astrologerId
      ) {
        setAstrologer((prev) => (prev ? { ...prev, is_online: true } : prev));
        if (payload.astrologerJoined) {
          setHasAstrologerJoined(true);
          setConsultation((prev) => (prev ? { ...prev, state: "ACTIVE" } : prev));
        }
      }
    };

    const handlePresenceChanged = (payload: any) => {
      if (payload.astrologerId === astrologerId) {
        setAstrologer((prev) => (prev ? { ...prev, is_online: Boolean(payload.isOnline) } : prev));
      }
    };

    const handleConsultationTick = (tick: any) => {
      if (tick.consultationId === consultation?.id) {
        if (tick.elapsedSeconds !== undefined) {
          setHasAstrologerJoined(true);
          setSessionDuration(Number(tick.elapsedSeconds));
        }
        if (typeof tick.walletBalance === "number" || typeof tick.remainingBalance === "number") {
          const bal = Number(tick.walletBalance ?? tick.remainingBalance);
          setLiveBalance(bal);
          setRemainingSeconds(
            typeof tick.remainingSeconds === "number"
              ? tick.remainingSeconds
              : Math.max(0, Math.floor((bal / Math.max(1, ratePerMin)) * 60))
          );
        }
      }
    };

    socket.on("astrologer_joined", handleAstrologerJoined);
    socket.on("user_joined_room", handleUserJoinedRoom);
    socket.on("consultation_status", handleConsultationStatus);
    socket.on("consultation_started", handleConsultationStarted);
    socket.on("astrologer_presence_changed", handlePresenceChanged);
    socket.on("consultation_tick", handleConsultationTick);

    return () => {
      socket.emit("leave_consultation", { consultationId: consultation.id });
      socket.off("chat_message", handleNewMessage);
      socket.off("consultation_ended", handleConsultationEnded);
      socket.off("consultation_cancelled", handleConsultationEnded);
      socket.off("insufficient_balance", handleInsufficientBalance);
      socket.off("wallet_low_balance_warning", handleLowBalanceWarning);
      socket.off("wallet_recharge_required", handleRechargeRequired);
      socket.off("consultation_recharge_paused", handleRechargePaused);
      socket.off("consultation_recharge_completed", handleRechargeCompleted);
      socket.off("consultation_recharge_resumed", handleRechargeCompleted);
      socket.off("astrologer_joined", handleAstrologerJoined);
      socket.off("user_joined_room", handleUserJoinedRoom);
      socket.off("consultation_status", handleConsultationStatus);
      socket.off("consultation_started", handleConsultationStarted);
      socket.off("astrologer_presence_changed", handlePresenceChanged);
      socket.off("consultation_tick", handleConsultationTick);
      socket.off("connect", joinRoom);
    };
  }, [socket, consultation?.id, astrologerId, astrologerName]);

  // Cancel / end active chat if customer navigates back or closes tab (skip if intentionally opening Recharge)
  useEffect(() => {
    const handleAbandonChat = () => {
      if (preserveSessionOnNavigateRef.current) return;
      const consId = activeConsIdRef.current;
      if (!consId || hasEndedRef.current) return;
      hasEndedRef.current = true;
      if (socket) {
        socket.emit("leave_consultation", { consultationId: consId });
      }
      consultationsService.end(consId, joinedRef.current ? durationRef.current : 0).catch(() => {});
    };

    window.addEventListener("popstate", handleAbandonChat);
    window.addEventListener("pagehide", handleAbandonChat);
    return () => {
      window.removeEventListener("popstate", handleAbandonChat);
      window.removeEventListener("pagehide", handleAbandonChat);
    };
  }, [socket]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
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
    e.target.value = "";
  };

  const handleSendMessage = async (textToSend: string, photoToSend?: string | null) => {
    const trimmed = textToSend.trim();
    const activePhoto = photoToSend !== undefined ? photoToSend : pendingPhoto;

    if ((!trimmed && !activePhoto) || !consultation?.id) return;

    const effectiveText = trimmed || (activePhoto ? "📷 Palm Photo for analysis" : "");
    const msgId = `client_${Date.now()}`;
    const newMsg: LocalChatMessage = {
      id: msgId,
      text: effectiveText,
      mediaUrl: activePhoto || undefined,
      messageType: activePhoto ? "image" : "text",
      isFromUser: true,
      timestamp: new Date().toISOString(),
      status: "SENDING",
    };

    setMessages((prev) => [...prev, newMsg]);
    setMessageText("");
    setPendingPhoto(null);

    const sendViaHttpFallback = async () => {
      try {
        const sent = await consultationsService.sendMessage({
          consultationId: consultation.id,
          recipientId: astrologerId,
          content: effectiveText,
          mediaUrl: activePhoto || undefined,
          messageType: activePhoto ? "image" : "text",
          id: msgId,
        });
        const persistedUrl = resolveChatMediaUrl((sent as any)?.mediaUrl || (sent as any)?.media_url);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  id: (sent as any)?.id || m.id,
                  mediaUrl: persistedUrl || m.mediaUrl,
                  status: "SENT",
                }
              : m
          )
        );
      } catch {
        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, status: "FAILED" } : m))
        );
      }
    };

    // Always send photo attachments via HTTP POST /chat/send so server stores image & broadcasts reliably
    if (activePhoto || !socket || !isConnected) {
      await sendViaHttpFallback();
      return;
    }

    // Text messages over Socket.IO with explicit ack + HTTP fallback on timeout/failure
    let ackSettled = false;
    const ackTimer = setTimeout(() => {
      if (!ackSettled) {
        ackSettled = true;
        sendViaHttpFallback();
      }
    }, 2500);

    socket.emit(
      "send_message",
      {
        consultationId: consultation.id,
        recipientId: astrologerId,
        content: effectiveText,
        messageType: "text",
        id: msgId,
      },
      (ack: any) => {
        if (ackSettled) return;
        ackSettled = true;
        clearTimeout(ackTimer);
        if (ack?.success) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId ? { ...m, id: ack?.message?.id || m.id, status: "SENT" } : m
            )
          );
        } else {
          sendViaHttpFallback();
        }
      }
    );
  };

  const handleEndSession = async () => {
    if (consultation?.id && !hasEndedRef.current) {
      hasEndedRef.current = true;
      try {
        if (socket) {
          socket.emit("leave_consultation", { consultationId: consultation.id });
        }
        await consultationsService.end(consultation.id, hasAstrologerJoined ? sessionDuration : 0);
      } catch (err) {
        console.error("Error ending session:", err);
      }
    }
    router.push("/astrologers");
  };

  const minutes = Math.floor(sessionDuration / 60);
  const seconds = sessionDuration % 60;
  const formattedTime = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  const currentCost = hasAstrologerJoined
    ? ((Math.max(0, sessionDuration) / 60) * ratePerMin).toFixed(2)
    : "0.00";

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#D97706]" />
        <span className="text-sm font-semibold text-[#18181B]">
          Connecting with {astrologerName}...
        </span>
      </div>
    );
  }

  if (error) {
    const isSelfError = error.toLowerCase().includes("consultation with yourself");
    const isAuthError =
      error.toLowerCase().includes("unauthorized") ||
      error.toLowerCase().includes("token") ||
      error.toLowerCase().includes("auth") ||
      error.toLowerCase().includes("login");

    if (isSelfError) {
      return (
        <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center space-y-4 max-w-md mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-[#FEF9C3] border border-[#FDE68A] flex items-center justify-center text-3xl shadow-xs">
            👤
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#18181B]">
              You Cannot Consult with Yourself
            </h2>
            <p className="text-xs text-[#71717A] leading-relaxed">
              You are currently logged in as this astrologer (<strong className="text-[#18181B]">{astrologerName}</strong>). Astrologers cannot book or chat with their own account. Please choose another certified astrologer to chat as a seeker, or open your practitioner portal.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 w-full pt-3">
            <button
              onClick={() => router.push("/astrologers")}
              className="w-full py-3 px-4 rounded-xl bg-[#FEF08A] hover:bg-[#FACC15] text-[#78350F] border border-[#F7C93E] text-xs font-bold transition-all shadow-2xs cursor-pointer"
            >
              Browse Available Astrologers
            </button>
          </div>
        </div>
      );
    }

    const isInsufficientError = error.toLowerCase().includes("insufficient") || error.toLowerCase().includes("balance");

    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center space-y-4 max-w-sm mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-amber-100 border border-[#FDE68A] flex items-center justify-center text-3xl">
          {isAuthError ? "🔐" : isInsufficientError ? "💰" : "⚠️"}
        </div>
        <h2 className="text-base font-bold text-[#18181B]">{error}</h2>
        <div className="flex flex-col sm:flex-row gap-2 w-full pt-2">
          {isInsufficientError && (
            <button
              onClick={handleGoToRecharge}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#18181B] text-xs font-bold transition-all shadow-xs"
            >
              Recharge Wallet
            </button>
          )}
          <button
            onClick={() => router.push("/astrologers")}
            className="flex-1 py-2.5 px-4 rounded-xl border border-zinc-300 text-xs font-semibold text-[#71717A] hover:bg-zinc-50 transition-colors"
          >
            All Astrologers
          </button>
          {isAuthError ? (
            <button
              onClick={() => router.push(`/login?redirect=/chat/${astrologerId}`)}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#FEF08A] hover:bg-[#FACC15] text-[#78350F] border border-[#F7C93E] text-xs font-bold transition-all"
            >
              Log In
            </button>
          ) : (
            <button
              onClick={() => initializeChat()}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#FEF08A] hover:bg-[#FACC15] text-[#78350F] border border-[#F7C93E] text-xs font-bold transition-all"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  const isLowBalance = typeof liveBalance === "number" && liveBalance < ratePerMin * 2;

  return (
    <div className="h-[calc(100dvh-4rem)] bg-white text-[#18181B] flex flex-col overflow-hidden">
      {/* ── Chat Header ── */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#FDE68A] px-2.5 sm:px-3 py-2 flex items-center justify-between gap-2 shadow-2xs shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={handleEndSession}
            className="p-1.5 -ml-1 rounded-full hover:bg-[#FFFBEB] text-[#18181B] transition-colors"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>

          <div className="w-10 h-10 rounded-full bg-[#FEF3C7] border border-[#FDE68A] overflow-hidden flex items-center justify-center font-bold text-sm text-[#B45309] flex-shrink-0">
            {astrologer?.avatar_url ? (
              <img
                src={astrologer.avatar_url}
                alt={astrologerName}
                className="w-full h-full object-cover"
                onError={(e) => {
                  const target = e.currentTarget;
                  target.onerror = null;
                  target.style.display = 'none';
                  const fallback = target.parentElement?.querySelector('.astro-chat-fallback');
                  if (fallback) (fallback as HTMLElement).style.display = 'flex';
                }}
              />
            ) : null}
            <span
              className={`w-full h-full items-center justify-center font-bold text-sm text-[#B45309] astro-chat-fallback ${
                astrologer?.avatar_url ? 'hidden' : 'flex'
              }`}
            >
              {astrologerName.slice(0, 2).toUpperCase()}
            </span>
          </div>

          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#18181B] truncate">{astrologerName}</h2>
            {consultation?.state === "ACTIVE" || astrologer?.is_online ? (
              <div className="flex items-center gap-1.5 text-xs text-[#10B981] font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                <span>Online (₹{ratePerMin}/min)</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs text-amber-600 font-semibold">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Offline &bull; Request Queued</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenInChatRecharge}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center gap-1 transition-all cursor-pointer border ${
              isLowBalance || lowBalanceNotice
                ? "bg-[#FEF08A] border-[#D97706] text-[#78350F] animate-pulse"
                : "bg-[#FFFBEB] border-[#F7C93E] text-[#78350F] hover:bg-[#FEF08A]"
            }`}
            title="Recharge Wallet right inside chat without losing session"
          >
            <WalletIcon className="w-3.5 h-3.5" />
            <span>{typeof liveBalance === "number" ? `₹${liveBalance.toFixed(0)} ` : ""}Recharge</span>
          </button>

          <button
            onClick={() => router.push(`/call/${astrologerId}`)}
            className="p-2 rounded-full bg-[#DCFCE7] text-[#166534] hover:bg-emerald-200 transition-colors cursor-pointer"
            title="Start Voice Call"
          >
            <Phone className="w-4 h-4" />
          </button>

          <button
            onClick={() => router.push(`/call/${astrologerId}?type=video`)}
            className="p-2 rounded-full bg-[#E0F2FE] text-[#0369A1] hover:bg-sky-200 transition-colors cursor-pointer"
            title="Start Video Call"
          >
            <Video className="w-4 h-4" />
          </button>

          <button
            onClick={handleEndSession}
            className="px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 font-bold text-xs transition-colors"
          >
            End
          </button>
        </div>
      </header>

      {/* ── Timer and Billing Bar ── */}
      <div className="bg-[#FEF3C7] border-b border-[#FDE68A] px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 text-xs font-bold text-[#92400E] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {hasAstrologerJoined ? (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span>Time: {formattedTime}</span>
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping shrink-0" />
              <span className="truncate">Waiting for {astrologerName}...</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {remainingSeconds !== null && (
            <span className={`font-bold ${remainingSeconds <= thresholdConfig.lowBalanceWarningSeconds ? "text-red-700" : "text-[#78350F]"}`}>
              {graceSecondsRemaining !== null && billingPaused
                ? `Grace: ${formatCountdownMmSs(graceSecondsRemaining)}`
                : `Left: ${formatCountdownMmSs(remainingSeconds)}`}
            </span>
          )}
          {typeof liveBalance === "number" && (
            <span className={`hidden sm:inline ${isLowBalance ? "text-red-700" : "text-[#78350F]"}`}>
              Wallet: ₹{liveBalance.toFixed(2)}
            </span>
          )}
          {hasAstrologerJoined ? (
            <span className="text-emerald-900 font-extrabold">Cost: ₹{currentCost}</span>
          ) : (
            <span className="text-amber-900 font-semibold">
              ₹0.00 billed <span className="hidden sm:inline opacity-75 font-normal text-[11px]">(₹{ratePerMin}/min once joined)</span>
            </span>
          )}
        </div>
      </div>

      {/* ── Low / Insufficient Wallet Balance Banner ── */}
      {(lowBalanceNotice || isLowBalance) && !showRechargePanel && (
        <div className="mx-3 mt-2.5 p-3 rounded-2xl bg-[#FEE2E2] border border-red-300 text-[#991B1B] flex items-center justify-between gap-3 max-w-2xl sm:mx-auto sm:w-full shrink-0">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold">
                {lowBalanceNotice || `Low Wallet Balance (₹${(liveBalance ?? 0).toFixed(2)})`}
              </p>
              <p className="text-[11px] opacity-90">
                Recharge now right inside chat without losing conversation history.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={isChatExpired ? handleGoToRecharge : handleOpenInChatRecharge}
            className="px-3.5 py-2 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#18181B] text-xs font-bold shrink-0 shadow-2xs cursor-pointer"
          >
            Recharge Wallet
          </button>
        </div>
      )}

      {/* ── Waiting for Astrologer to Join Banner ── */}
      {!hasAstrologerJoined && (
        <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 text-amber-950 shadow-xs flex items-start gap-3 max-w-2xl sm:mx-auto sm:w-full animate-in fade-in">
          <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0 mt-0.5">
            <Clock className="w-4 h-4 text-amber-700 animate-pulse" />
          </div>
          <div className="space-y-0.5 min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold text-amber-900">
                Waiting for {astrologerName} to enter the chat
              </h4>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-bold">
                No amount deducted
              </span>
            </div>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              Your wallet will <strong>not be deducted</strong> until the astrologer enters this chat. You can type your questions or birth details below in advance.
            </p>
          </div>
        </div>
      )}

      {/* ── Messages List ── */}
      <div
        ref={chatContainerRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          setShowScrollBottom(distFromBottom > 140);
        }}
        className="relative flex-1 overflow-y-auto p-4 space-y-3 max-w-2xl w-full mx-auto"
      >
        {messages.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
            <p className="text-xs sm:text-sm font-medium text-[#71717A]">
              🕉️ Start your consultation with {astrologerName}
            </p>
            <button
              onClick={() => handleSendMessage("Namaste Pandit Ji 🙏")}
              className="px-4 py-2 rounded-full bg-white border border-[#FDE68A] hover:bg-[#FFFBEB] text-xs font-bold text-[#18181B] shadow-2xs transition-all"
            >
              Namaste Pandit Ji 🙏
            </button>
          </div>
        ) : (
          messages.map((message) => {
            if (message.isSystem) {
              return (
                <div key={message.id} className="flex justify-center my-2">
                  <span className="max-w-md text-center px-4 py-2 rounded-2xl bg-[#FFFBEB] border border-[#FEF08A] text-[11px] font-semibold text-[#78350F] leading-relaxed">
                    {message.text}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={message.id}
                className={`flex flex-col ${message.isFromUser ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[280px] sm:max-w-md p-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                    message.isFromUser
                      ? "bg-[#D97706] text-white rounded-br-xs shadow-xs"
                      : "bg-[#FFFBEB] border border-[#FEF08A] text-[#18181B] rounded-bl-xs shadow-2xs"
                  }`}
                >
                  {message.mediaUrl && (
                    <div className="relative mb-2 overflow-hidden rounded-xl bg-black/10 group cursor-pointer">
                      <img
                        src={resolveChatMediaUrl(message.mediaUrl)}
                        alt="Palm Photo"
                        onClick={() => setSelectedImageModal(resolveChatMediaUrl(message.mediaUrl) || null)}
                        className="max-h-64 sm:max-h-80 w-full object-contain rounded-xl hover:opacity-95 transition-opacity"
                      />
                      <div className="absolute bottom-2 right-2 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-md flex items-center gap-1 opacity-80 group-hover:opacity-100">
                        <ZoomIn className="w-3 h-3" />
                        <span>Tap to zoom</span>
                      </div>
                    </div>
                  )}
                  {message.messageType === "muhurat_result" && message.metadata?.kind === "muhurat_details" ? (
                    <div className="space-y-2 text-[#18181B]">
                      <div className="flex items-center justify-between gap-2 border-b border-[#F7C93E] pb-1.5">
                        <span className="font-extrabold text-xs text-[#92400E]">
                          🕉️ {message.metadata.eventName || "Finalized Muhurat"}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          Confirmed
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                        <div><strong>Date:</strong> {message.metadata.recommendedDate}</div>
                        <div><strong>Time:</strong> {message.metadata.recommendedTime}</div>
                        <div><strong>Tithi:</strong> {message.metadata.tithi}</div>
                        <div><strong>Nakshatra:</strong> {message.metadata.nakshatra}</div>
                      </div>
                      {message.metadata.suitableTimings && (
                        <div className="text-[11px]">
                          <strong>Suitable Timings:</strong> {message.metadata.suitableTimings}
                        </div>
                      )}
                      {message.metadata.additionalInstructions && (
                        <div className="text-[11px]">
                          <strong>Instructions:</strong> {message.metadata.additionalInstructions}
                        </div>
                      )}
                      {message.metadata.astrologerRemarks && (
                        <div className="text-[11px] text-[#78350F]">
                          <strong>Remarks:</strong> {message.metadata.astrologerRemarks}
                        </div>
                      )}
                    </div>
                  ) : (
                    message.text && <p className="px-1.5 whitespace-pre-wrap">{message.text}</p>
                  )}
                </div>

                {message.isFromUser && message.status === "SENDING" && (
                  <span className="text-[10px] text-[#A1A1AA] mr-1 mt-0.5">Sending...</span>
                )}
                {message.isFromUser && message.status === "FAILED" && (
                  <span className="text-[10px] text-rose-500 mr-1 mt-0.5">Not delivered</span>
                )}
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {showScrollBottom && (
        <div className="flex justify-center -mt-10 mb-2 pointer-events-none z-20">
          <button
            type="button"
            onClick={() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })}
            className="pointer-events-auto px-3 py-1.5 rounded-full bg-[#FEF08A] border border-[#F7C93E] text-[#78350F] text-xs font-bold shadow-md flex items-center gap-1"
          >
            <ArrowDown className="w-3.5 h-3.5" /> Latest
          </button>
        </div>
      )}

      {/* ── Docked In-Chat Recharge Panel (Matching Reference Video, Preserves Messages Above) ── */}
      {showRechargePanel && !isChatExpired && consultation?.id && (
        <div className="max-w-2xl w-full mx-auto px-3 pb-2 shrink-0 z-20 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <InSessionRechargePanel
            consultationId={consultation.id}
            variant="chat"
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
              setLowBalanceNotice(null);
              setHasDismissedAutoPanel(false);
              setShowRechargePanel(false);
            }}
            onNavigateWallet={handleGoToRecharge}
          />
        </div>
      )}

      {/* ── Fixed Input Bar (ChatScreen.kt line 593) ── */}
      {isChatExpired ? (
        <div className="sticky bottom-0 bg-white border-t border-red-200 p-4 text-center space-y-2.5 shadow-lg">
          <p className="text-xs font-semibold text-red-700">
            Chat ended cleanly due to insufficient balance. Conversation history above is preserved.
          </p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleGoToRecharge}
              className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold cursor-pointer"
            >
              Recharge Wallet
            </button>
            <button
              type="button"
              onClick={() => router.push("/astrologers")}
              className="px-4 py-2 rounded-xl border border-zinc-300 text-xs font-semibold text-zinc-700 cursor-pointer"
            >
              Back to Astrologers
            </button>
          </div>
        </div>
      ) : (
      <div className="sticky bottom-0 bg-white border-t border-[#FDE68A] p-2.5 sm:p-3 shadow-lg">
        {/* Pending Palm Photo Preview Bar */}
        {pendingPhoto && (
          <div className="max-w-2xl mx-auto mb-2.5 p-2 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 rounded-2xl flex items-center justify-between shadow-2xs">
            <div className="flex items-center gap-3">
              <img
                src={pendingPhoto}
                alt="Palm preview"
                className="w-12 h-12 object-cover rounded-xl border-2 border-amber-300 shadow-2xs"
              />
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-amber-950">✋ Palm Photo Attached</span>
                  <span className="text-[10px] bg-amber-200 text-amber-900 font-bold px-1.5 py-0.2 rounded">Ready</span>
                </div>
                <p className="text-[11px] text-zinc-500">Pandit {astrologerName} will inspect your hand lines</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPendingPhoto(null)}
              className="p-1.5 text-zinc-400 hover:text-zinc-700 rounded-lg hover:bg-amber-100/60 transition-colors"
              title="Remove photo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage(messageText);
          }}
          className="max-w-2xl mx-auto flex items-center gap-2"
        >
          {/* Take Photo with Camera */}
          <label
            className="w-10 h-10 rounded-full bg-[#FFFBEB] border border-[#FDE68A] hover:bg-[#FEF3C7] text-amber-800 flex items-center justify-center transition-all cursor-pointer flex-shrink-0 shadow-2xs"
            title="Take Palm Photo with Camera"
          >
            <Camera className="w-4 h-4 text-[#D97706]" />
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handlePhotoSelected}
            />
          </label>

          {/* Upload Photo from Gallery */}
          <label
            className="w-10 h-10 rounded-full bg-[#FFFBEB] border border-[#FDE68A] hover:bg-[#FEF3C7] text-amber-800 flex items-center justify-center transition-all cursor-pointer flex-shrink-0 shadow-2xs"
            title="Choose Palm Photo from Gallery"
          >
            <ImageIcon className="w-4 h-4 text-[#D97706]" />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoSelected}
            />
          </label>

          <input
            type="text"
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder={pendingPhoto ? "Add note (e.g. Right hand, career lines)..." : "Type a message or attach palm photo..."}
            className="flex-1 px-4 py-2.5 bg-[#FFFFFF] border border-[#FDE68A] focus:border-[#D97706] rounded-full text-xs sm:text-sm text-[#18181B] focus:outline-none transition-colors"
          />

          <button
            type="submit"
            disabled={!messageText.trim() && !pendingPhoto}
            className="w-10 h-10 rounded-full bg-[#D97706] hover:bg-[#B45309] disabled:opacity-40 text-white flex items-center justify-center transition-all flex-shrink-0 cursor-pointer shadow-xs"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
      )}

      {/* ── Image Lightbox Modal ── */}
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
    </div>
  );
}
