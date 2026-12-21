import { api } from './api-client';
import { Socket } from 'socket.io-client';

export interface WebRTCConnectionOptions {
  consultationId: string;
  sessionId: string;
  type: 'voice' | 'call' | 'video';
  socket: Socket;
  isInitiator: boolean;
  currentUserId?: string;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
  onIceConnectionStateChange?: (state: RTCIceConnectionState) => void;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:stun2.l.google.com:19302',
      'stun:stun.cloudflare.com:3478',
    ],
  },
];

let cachedIceServers: { servers: RTCIceServer[]; fetchedAt: number } | null = null;
const ICE_CACHE_TTL_MS = 5 * 60 * 1000;

async function getIceServersFast(): Promise<RTCIceServer[]> {
  if (cachedIceServers && Date.now() - cachedIceServers.fetchedAt < ICE_CACHE_TTL_MS) {
    return cachedIceServers.servers;
  }
  try {
    const res = await Promise.race([
      api.get('/calls/ice-servers'),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
    ]);
    if (res && (res as any).data?.iceServers?.length) {
      cachedIceServers = { servers: (res as any).data.iceServers, fetchedAt: Date.now() };
      return cachedIceServers.servers;
    }
  } catch {
    // Fallback to STUN
  }
  return DEFAULT_ICE_SERVERS;
}

export class WebRTCClient {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private options: WebRTCConnectionOptions;
  private isDisposed = false;
  private isEnded = false;
  private pendingIceCandidates: RTCIceCandidateInit[] = [];
  private isSettingRemoteDesc = false;
  private hasRestartedIce = false;

  private onOfferHandler: ((data: any) => void) | null = null;
  private onAnswerHandler: ((data: any) => void) | null = null;
  private onIceHandler: ((data: any) => void) | null = null;

  constructor(options: WebRTCConnectionOptions) {
    this.options = options;
  }

  private isMobileBrowser(): boolean {
    if (typeof navigator === 'undefined') return false;
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  }

  async initialize(): Promise<MediaStream> {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone/camera access requires HTTPS or a supported browser.');
    }

    const isMobile = this.isMobileBrowser();
    const isVideo = this.options.type === 'video';
    const constraints: MediaStreamConstraints = {
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: isVideo
        ? isMobile
          ? { width: { ideal: 480, max: 640 }, height: { ideal: 360, max: 480 }, frameRate: { ideal: 15, max: 24 }, facingMode: 'user' }
          : { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
        : false,
    };

    const getMediaPromise = navigator.mediaDevices.getUserMedia(constraints).catch((err: any) => {
      if (isVideo && (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError')) {
        return navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
      }
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        throw new Error('Microphone permission denied. Please allow Microphone access in browser site settings.');
      }
      if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        throw new Error('No working microphone was detected on this device.');
      }
      if (err?.name === 'NotReadableError') {
        throw new Error('Microphone is currently in use by another application or tab.');
      }
      throw err;
    });

    // Run ICE server lookup in parallel with microphone/camera permission capture
    const [iceServers, localStream] = await Promise.all([getIceServersFast(), getMediaPromise]);
    this.localStream = localStream;

    if (this.isDisposed) {
      this.stopLocalStream();
      throw new Error('WebRTC client disposed after getUserMedia');
    }

    this.localStream.getAudioTracks().forEach((t) => {
      t.enabled = true;
    });

    this.pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 4 });
    this.remoteStream = new MediaStream();

    this.localStream.getTracks().forEach((track) => {
      if (this.pc && this.localStream) {
        this.pc.addTrack(track, this.localStream);
      }
    });

    this.pc.ontrack = (event) => {
      if (this.isDisposed) return;
      if (!this.remoteStream) {
        this.remoteStream = new MediaStream();
      }
      const incomingStream = event.streams && event.streams[0];
      if (incomingStream) {
        incomingStream.getTracks().forEach((t) => {
          if (this.remoteStream && !this.remoteStream.getTracks().some((existing) => existing.id === t.id)) {
            this.remoteStream.addTrack(t);
          }
        });
      } else if (event.track) {
        if (!this.remoteStream.getTracks().some((existing) => existing.id === event.track.id)) {
          this.remoteStream.addTrack(event.track);
        }
      }
      this.options.onRemoteStream(this.remoteStream);
    };

    this.pc.onicecandidate = (event) => {
      if (event.candidate && !this.isDisposed) {
        this.options.socket.emit('webrtc_ice_candidate', {
          consultationId: this.options.consultationId,
          sessionId: this.options.sessionId,
          candidate: event.candidate,
        });
      }
    };

    this.pc.oniceconnectionstatechange = () => {
      if (!this.isDisposed && !this.isEnded && this.pc) {
        const iceState = this.pc.iceConnectionState;
        if (iceState === 'connected' || iceState === 'completed') {
          this.hasRestartedIce = false;
        } else if (iceState === 'disconnected' && !this.hasRestartedIce && !this.isEnded) {
          setTimeout(() => {
            if (!this.isDisposed && !this.isEnded && this.pc &&
              (this.pc.iceConnectionState === 'disconnected' || this.pc.iceConnectionState === 'failed')) {
              this.hasRestartedIce = true;
              try {
                this.pc.restartIce();
                if (this.options.isInitiator) {
                  this.createAndSendOffer(true);
                }
              } catch {
                // ignore
              }
            }
          }, 2500);
        } else if (iceState === 'failed' && !this.hasRestartedIce && !this.isEnded) {
          this.hasRestartedIce = true;
          try {
            this.pc.restartIce();
            if (this.options.isInitiator) {
              this.createAndSendOffer(true);
            }
          } catch {
            // ignore
          }
        }
        if (this.options.onIceConnectionStateChange) {
          this.options.onIceConnectionStateChange(iceState);
        }
      }
    };

    this.pc.onconnectionstatechange = () => {
      if (!this.isDisposed && !this.isEnded && this.pc) {
        if (this.pc.connectionState === 'failed' && !this.hasRestartedIce && !this.isEnded) {
          this.hasRestartedIce = true;
          try {
            this.pc.restartIce();
          } catch {
            // ignore
          }
        }
        if (this.options.onConnectionStateChange) {
          this.options.onConnectionStateChange(this.pc.connectionState);
        }
      }
    };

    this.options.socket.emit('join_consultation', {
      consultationId: this.options.consultationId,
    });

    this.setupSignaling();

    if (this.options.isInitiator) {
      await this.createAndSendOffer();
    }

    return this.localStream;
  }

  async createAndSendOffer(force = false) {
    if (this.isDisposed || !this.pc) return;
    try {
      if (this.pc.signalingState === 'have-local-offer' && force && this.pc.localDescription && !this.pc.remoteDescription) {
        this.options.socket.emit('webrtc_offer', {
          consultationId: this.options.consultationId,
          sessionId: this.options.sessionId,
          offer: this.pc.localDescription,
          sdp: this.pc.localDescription,
        });
        return;
      }
      if (this.pc.signalingState !== 'stable') return;
      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      this.options.socket.emit('webrtc_offer', {
        consultationId: this.options.consultationId,
        sessionId: this.options.sessionId,
        offer,
        sdp: offer,
      });
    } catch (err) {
      console.error('[WebRTC] Failed to create/send offer:', err);
    }
  }

  private async flushPendingIceCandidates() {
    if (!this.pc || !this.pc.remoteDescription || this.isDisposed) return;
    while (this.pendingIceCandidates.length > 0) {
      const candidate = this.pendingIceCandidates.shift();
      if (candidate) {
        try {
          await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.warn('[WebRTC] ICE candidate flush notice:', err);
        }
      }
    }
  }

  private setupSignaling() {
    const { socket, consultationId, currentUserId } = this.options;

    this.onOfferHandler = async (data: any) => {
      if (this.isDisposed || !this.pc || data?.consultationId !== consultationId) return;
      if (currentUserId && data?.from === currentUserId) return;

      try {
        const sdp = data.offer || data.sdp;
        if (!sdp) return;
        if (this.pc.signalingState !== 'stable' && this.pc.signalingState !== 'have-remote-offer') {
          return;
        }
        this.isSettingRemoteDesc = true;
        await this.pc.setRemoteDescription(new RTCSessionDescription(sdp));
        this.isSettingRemoteDesc = false;
        await this.flushPendingIceCandidates();

        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);

        socket.emit('webrtc_answer', {
          consultationId: this.options.consultationId,
          sessionId: this.options.sessionId,
          answer,
          sdp: answer,
        });
      } catch (err) {
        this.isSettingRemoteDesc = false;
        console.error('[WebRTC] Error handling offer:', err);
      }
    };

    this.onAnswerHandler = async (data: any) => {
      if (this.isDisposed || !this.pc || data?.consultationId !== consultationId) return;
      if (currentUserId && data?.from === currentUserId) return;

      try {
        const sdp = data.answer || data.sdp;
        if (!sdp) return;
        if (this.pc.signalingState === 'have-local-offer') {
          this.isSettingRemoteDesc = true;
          await this.pc.setRemoteDescription(new RTCSessionDescription(sdp));
          this.isSettingRemoteDesc = false;
          await this.flushPendingIceCandidates();
        }
      } catch (err) {
        this.isSettingRemoteDesc = false;
        console.error('[WebRTC] Error handling answer:', err);
      }
    };

    this.onIceHandler = async (data: any) => {
      if (this.isDisposed || !this.pc || data?.consultationId !== consultationId) return;
      if (currentUserId && data?.from === currentUserId) return;

      try {
        if (!data?.candidate) return;
        if (!this.pc.remoteDescription || this.isSettingRemoteDesc) {
          if (this.pendingIceCandidates.length < 100) {
            this.pendingIceCandidates.push(data.candidate);
          }
          return;
        }
        await this.pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      } catch (err) {
        console.warn('[WebRTC] Error adding ICE candidate:', err);
      }
    };

    socket.on('webrtc_offer', this.onOfferHandler);
    socket.on('webrtc_answer', this.onAnswerHandler);
    socket.on('webrtc_ice_candidate', this.onIceHandler);
  }

  hasRemoteDescription(): boolean {
    return Boolean(this.pc?.remoteDescription);
  }

  toggleAudio(enabled: boolean) {
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        track.enabled = enabled;
      });
    }
  }

  toggleVideo(enabled: boolean) {
    if (this.localStream) {
      this.localStream.getVideoTracks().forEach((track) => {
        track.enabled = enabled;
      });
    }
  }

  private stopLocalStream() {
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.localStream = null;
    }
  }

  markEnded() {
    this.isEnded = true;
  }

  dispose() {
    this.isEnded = true;
    this.isDisposed = true;
    this.pendingIceCandidates = [];

    const { socket } = this.options;
    if (socket) {
      if (this.onOfferHandler) socket.off('webrtc_offer', this.onOfferHandler);
      if (this.onAnswerHandler) socket.off('webrtc_answer', this.onAnswerHandler);
      if (this.onIceHandler) socket.off('webrtc_ice_candidate', this.onIceHandler);
    }
    this.onOfferHandler = null;
    this.onAnswerHandler = null;
    this.onIceHandler = null;

    this.stopLocalStream();
    this.remoteStream = null;

    if (this.pc) {
      try {
        this.pc.ontrack = null;
        this.pc.onicecandidate = null;
        this.pc.oniceconnectionstatechange = null;
        this.pc.onconnectionstatechange = null;
        this.pc.close();
      } catch {
        // ignore
      }
      this.pc = null;
    }
  }
}
