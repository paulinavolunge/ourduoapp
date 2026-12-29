const MUTE_KEY = "syncup_v2_muted";

let audioCtx: AudioContext | null = null;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!audioCtx) {
      audioCtx = new Ctor();
    }
    if (audioCtx.state === "suspended") {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function isSoundMuted(): boolean {
  if (!canUseStorage()) return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "true" : "false");
  } catch {
    // ignore storage quota errors
  }
}

export function unlockSound(): void {
  if (isSoundMuted()) return;
  getAudioContext();
}

function playTone(
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: OscillatorType = "triangle",
  volume = 0.14,
  delaySec = 0
): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.012, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // audio playback is strictly best-effort
  }
}

export const sound = {
  /** Short warm woody pop for selecting an option or button */
  tap(): void {
    playTone(210, 290, 0.055, "triangle", 0.12);
  },

  /** Crisp two-note lock-in chime when committing a secret answer */
  lockIn(): void {
    playTone(523.25, 523.25, 0.08, "triangle", 0.13, 0);
    playTone(783.99, 783.99, 0.11, "triangle", 0.14, 0.065);
  },

  /** Soft marimba lift when pulling back the privacy curtain */
  curtainOpen(): void {
    playTone(329.63, 392.0, 0.075, "sine", 0.11, 0);
    playTone(493.88, 523.25, 0.1, "triangle", 0.12, 0.05);
  },

  /** Countdown tick, higher pitch when urgent */
  tick(urgent = false): void {
    playTone(urgent ? 880 : 620, urgent ? 840 : 600, 0.038, "square", urgent ? 0.06 : 0.04);
  },

  /** Combo pitch-climbing blitz tap */
  blitzPick(comboIndex: number): void {
    const scale = [392, 440, 493.88, 523.25, 587.33, 659.25, 783.99, 880];
    const freq = scale[comboIndex % scale.length];
    playTone(freq, freq * 1.06, 0.08, "triangle", 0.13);
  },

  /** Playful suspenseful rising triad before reveal */
  drumroll(): void {
    playTone(261.63, 277.18, 0.08, "triangle", 0.11, 0);
    playTone(311.13, 329.63, 0.08, "triangle", 0.12, 0.11);
    playTone(369.99, 392.0, 0.12, "triangle", 0.14, 0.22);
  },

  /** Hit = uplifting major triad, Miss = comical soft slide */
  reveal(isHit: boolean): void {
    if (isHit) {
      playTone(523.25, 523.25, 0.14, "triangle", 0.14, 0);
      playTone(659.25, 659.25, 0.15, "triangle", 0.14, 0.07);
      playTone(783.99, 783.99, 0.24, "triangle", 0.16, 0.14);
    } else {
      playTone(330, 220, 0.18, "sawtooth", 0.055, 0);
      playTone(220, 155, 0.22, "triangle", 0.09, 0.12);
    }
  },

  /** Upbeat victory arpeggio for final leaderboard */
  fanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(n, n, idx === notes.length - 1 ? 0.36 : 0.12, "triangle", 0.15, idx * 0.09);
    });
  },
};
