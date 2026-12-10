'use client';

import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { getSocketBaseUrl } from '../lib/api-config';
import { getToken } from '../lib/api-client';
import { useAuth } from './AuthContext';
import { installCallAudioUnlockListeners } from '../lib/call-audio';

export interface IncomingCallData {
  consultationId: string;
  sessionId: string;
  callerId: string;
  callerName: string;
  isReturnCall?: boolean;
  type: 'voice' | 'video';
  status: string;
  timestamp: string;
}

export interface ConsultationTickData {
  consultationId: string;
  elapsedSeconds: number;
  billedMinute: number;
  incrementalCharge: number;
  totalCharged: number;
  remainingBalance: number;
  currency: string;
}

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  incomingCall: IncomingCallData | null;
  lastTick: ConsultationTickData | null;
  walletBalance: number | null;
  clearIncomingCall: () => void;
  joinConsultation: (consultationId: string) => void;
  leaveConsultation: (consultationId: string) => void;
  sendMessage: (data: any, callback?: (res: any) => void) => void;
  sendCallInvite: (data: { consultationId: string; type: 'voice' | 'video'; sessionId?: string; callerName?: string }, callback?: (res: any) => void) => void;
  acceptCall: (data: { consultationId: string; sessionId: string }) => void;
  rejectCall: (data: { consultationId: string; sessionId: string; reason?: string }) => void;
  endCall: (data: { consultationId: string; sessionId: string; durationSeconds?: number }) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [incomingCall, setIncomingCall] = useState<IncomingCallData | null>(null);
  const [lastTick, setLastTick] = useState<ConsultationTickData | null>(null);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const endedCallIdsRef = useRef<Set<string>>(new Set());

  const markCallEndedLocally = useCallback((consultationId?: string) => {
    if (!consultationId) return;
    if (endedCallIdsRef.current.size > 500) {
      endedCallIdsRef.current.clear();
    }
    endedCallIdsRef.current.add(consultationId);
  }, []);

  useEffect(() => installCallAudioUnlockListeners(), []);

  useEffect(() => {
    const token = getToken();
    const socketUrl = getSocketBaseUrl();

    const socketInstance = io(socketUrl, {
      auth: { token: token || '' },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    socketRef.current = socketInstance;
    setSocket(socketInstance);

    socketInstance.on('connect', () => {
      setIsConnected(true);
      const liveToken = getToken();
      if (liveToken) {
        socketInstance.emit('reauthenticate', { token: liveToken });
      }
    });

    socketInstance.on('disconnect', () => {
      setIsConnected(false);
    });

    // Realtime Wallet Balance Updates from Server
    socketInstance.on('wallet_updated', (data: { balance: number; currency: string }) => {
      if (typeof data.balance === 'number') {
        setWalletBalance(data.balance);
      }
    });

    // Authoritative Continuous Minute Tick
    socketInstance.on('consultation_tick', (tick: ConsultationTickData) => {
      setLastTick(tick);
      if (typeof tick.remainingBalance === 'number') {
        setWalletBalance(tick.remainingBalance);
      }
    });

    // Incoming Call Modal Handler
    socketInstance.on('incoming_call', (data: IncomingCallData) => {
      if (data?.consultationId && endedCallIdsRef.current.has(data.consultationId)) return;
      if (data.callerId !== user?.id) {
        setIncomingCall(data);
      }
    });

    socketInstance.on('call_invite', (data: IncomingCallData) => {
      if (data?.consultationId && endedCallIdsRef.current.has(data.consultationId)) return;
      if (data.callerId !== user?.id) {
        setIncomingCall(data);
      }
    });

    const clearCallByConsultation = (data: any) => {
      const cId = data?.consultationId || data?.id;
      if (cId) {
        markCallEndedLocally(cId);
        setIncomingCall((prev) => (prev && prev.consultationId === cId ? null : prev));
      } else {
        setIncomingCall(null);
      }
    };

    socketInstance.on('call_end', clearCallByConsultation);
    socketInstance.on('call_ended', clearCallByConsultation);
    socketInstance.on('call_reject', clearCallByConsultation);
    socketInstance.on('call_rejected', clearCallByConsultation);
    socketInstance.on('consultation_ended', clearCallByConsultation);
    socketInstance.on('consultation_cancelled', clearCallByConsultation);

    return () => {
      socketInstance.disconnect();
    };
  }, [user?.id]);

  const clearIncomingCall = useCallback(() => {
    setIncomingCall(null);
  }, []);

  const joinConsultation = useCallback((consultationId: string) => {
    if (socketRef.current && consultationId) {
      socketRef.current.emit('join_consultation', { consultationId });
    }
  }, []);

  const leaveConsultation = useCallback((consultationId: string) => {
    if (socketRef.current && consultationId) {
      socketRef.current.emit('leave_consultation', { consultationId });
    }
  }, []);

  const sendMessage = useCallback((data: any, callback?: (res: any) => void) => {
    if (socketRef.current) {
      socketRef.current.emit('send_message', data, callback);
    }
  }, []);

  const sendCallInvite = useCallback((
    data: { consultationId: string; type: 'voice' | 'video'; sessionId?: string; callerName?: string },
    callback?: (res: any) => void
  ) => {
    if (socketRef.current) {
      socketRef.current.emit('call_invite', data, callback);
    }
  }, []);

  const acceptCall = useCallback((data: { consultationId: string; sessionId: string }) => {
    if (socketRef.current) {
      socketRef.current.emit('call_accept', data);
    }
    setIncomingCall(null);
  }, []);

  const rejectCall = useCallback((data: { consultationId: string; sessionId: string; reason?: string }) => {
    markCallEndedLocally(data.consultationId);
    if (socketRef.current) {
      socketRef.current.emit('call_reject', data);
    }
    setIncomingCall(null);
  }, [markCallEndedLocally]);

  const endCall = useCallback((data: { consultationId: string; sessionId: string; durationSeconds?: number }) => {
    markCallEndedLocally(data.consultationId);
    if (socketRef.current) {
      socketRef.current.emit('call_end', data);
    }
  }, [markCallEndedLocally]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        isConnected,
        incomingCall,
        lastTick,
        walletBalance,
        clearIncomingCall,
        joinConsultation,
        leaveConsultation,
        sendMessage,
        sendCallInvite,
        acceptCall,
        rejectCall,
        endCall,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}
