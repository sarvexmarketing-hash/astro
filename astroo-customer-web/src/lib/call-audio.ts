/**
 * Web Audio call ring synthesizer for outgoing ringback and incoming call ringtones.
 * Maintains a singleton AudioContext pre-unlocked on user interaction so rings play cleanly.
 */

type RingMode = 'outgoing' | 'incoming';

let sharedCtx: AudioContext | null = null;
let activeTimer: ReturnType<typeof setInterval> | null = null;
let activeTimeouts: Array<ReturnType<typeof setTimeout>> = [];
let activeNodes: AudioNode[] = [];
let activeMode: RingMode | null = null;
let pendingMode: RingMode | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCtx && sharedCtx.state !== 'closed') {
    return sharedCtx;
  }
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextClass) return null;
  try {
    sharedCtx = new AudioContextClass();
    return sharedCtx;
  } catch {
    return null;
  }
}

export function unlockCallAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        // If a ring was waiting on browser autoplay unlock, trigger immediately on unlock
        if (pendingMode && !activeTimer) {
          const mode = pendingMode;
          pendingMode = null;
          startRingLoop(mode);
        }
      })
      .catch(() => {});
  }
}

export function installCallAudioUnlockListeners(): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => unlockCallAudio();
  window.addEventListener('pointerdown', handler, { passive: true });
  window.addEventListener('touchstart', handler, { passive: true });
  window.addEventListener('keydown', handler, { passive: true });
  return () => {
    window.removeEventListener('pointerdown', handler);
    window.removeEventListener('touchstart', handler);
    window.removeEventListener('keydown', handler);
  };
}

function clearScheduledAudio(): void {
  if (activeTimer) {
    clearInterval(activeTimer);
    activeTimer = null;
  }
  activeTimeouts.forEach((t) => clearTimeout(t));
  activeTimeouts = [];
  activeNodes.forEach((node) => {
    try {
      if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
        (node as OscillatorNode).stop();
      }
      node.disconnect();
    } catch {
      // ignore already-stopped nodes
    }
  });
  activeNodes = [];
}

function playDualToneBurst(
  ctx: AudioContext,
  freqs: number[],
  durationSec: number,
  peakGain: number,
  waveType: OscillatorType = 'sine'
): void {
  const now = ctx.currentTime;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.0001, now);
  masterGain.gain.linearRampToValueAtTime(peakGain, now + 0.015);
  masterGain.gain.setValueAtTime(peakGain, Math.max(now + 0.02, now + durationSec - 0.025));
  masterGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  masterGain.connect(ctx.destination);
  activeNodes.push(masterGain);

  freqs.forEach((freq) => {
    const osc = ctx.createOscillator();
    osc.type = waveType;
    osc.frequency.setValueAtTime(freq, now);
    osc.connect(masterGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
    activeNodes.push(osc);
    osc.onended = () => {
      try {
        osc.disconnect();
      } catch {
        // ignore
      }
    };
  });
}

function playOutgoingCycle(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if (ctx.state !== 'running') return;

  // Classic double-pulse ringback cadence: 0.4s ON, 0.2s OFF, 0.4s ON (every 3.0s)
  playDualToneBurst(ctx, [400, 450], 0.4, 0.08, 'sine');
  const secondPulse = setTimeout(() => {
    if (activeMode !== 'outgoing') return;
    const liveCtx = getAudioContext();
    if (liveCtx && liveCtx.state === 'running') {
      playDualToneBurst(liveCtx, [400, 450], 0.4, 0.08, 'sine');
    }
  }, 600);
  activeTimeouts.push(secondPulse);
}

function playIncomingCycle(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if (ctx.state !== 'running') return;

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([260, 140, 260]);
    } catch {
      // ignore vibration errors
    }
  }

  // Cheerful, clear two-chord phone ring cadence repeating every 2.4s
  const steps: Array<{ delayMs: number; freqs: number[]; dur: number }> = [
    { delayMs: 0, freqs: [784, 987.77], dur: 0.2 },
    { delayMs: 220, freqs: [880, 1174.66], dur: 0.2 },
    { delayMs: 440, freqs: [784, 987.77], dur: 0.2 },
    { delayMs: 660, freqs: [880, 1174.66], dur: 0.35 },
  ];

  steps.forEach((step) => {
    const timer = setTimeout(() => {
      if (activeMode !== 'incoming') return;
      const liveCtx = getAudioContext();
      if (liveCtx && liveCtx.state === 'running') {
        playDualToneBurst(liveCtx, step.freqs, step.dur, 0.14, 'triangle');
      }
    }, step.delayMs);
    activeTimeouts.push(timer);
  });
}

function startRingLoop(mode: RingMode): void {
  if (activeMode === mode && activeTimer) return;
  stopCallRing();

  activeMode = mode;
  pendingMode = mode;
  unlockCallAudio();

  const runCycle = mode === 'outgoing' ? playOutgoingCycle : playIncomingCycle;
  const intervalMs = mode === 'outgoing' ? 3000 : 2400;

  runCycle();
  activeTimer = setInterval(runCycle, intervalMs);
}

export function startOutgoingRing(): void {
  startRingLoop('outgoing');
}

export function startIncomingRing(): void {
  startRingLoop('incoming');
}

export function stopCallRing(): void {
  activeMode = null;
  pendingMode = null;
  clearScheduledAudio();
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
}
