export type SfxEvent =
  | "card_play"
  | "card_draw"
  | "stack_hit"
  | "mercy_ko"
  | "uno_call"
  | "uno_catch"
  | "reverse"
  | "victory";

export type SfxHandler = (event: SfxEvent) => void;

const SFX_MUTE_STORAGE_KEY = "uno_mercy_sfx_muted";

let customHandler: SfxHandler | null = null;
let sharedAudioCtx: AudioContext | null = null;
let memoryMuted: boolean | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0
): void {
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(30, freqEnd),
    now + durationSec
  );

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.01);
}

function playProceduralCue(event: SfxEvent): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (event) {
    case "card_play":
      playTone(ctx, 290, 150, 0.065, "triangle", 0.09);
      break;
    case "card_draw":
      playTone(ctx, 420, 560, 0.055, "sine", 0.06);
      break;
    case "stack_hit":
      playTone(ctx, 180, 70, 0.19, "sawtooth", 0.11);
      playTone(ctx, 260, 110, 0.12, "triangle", 0.08, 0.04);
      break;
    case "mercy_ko":
      playTone(ctx, 150, 42, 0.34, "sawtooth", 0.14);
      playTone(ctx, 95, 38, 0.28, "square", 0.08, 0.06);
      break;
    case "uno_call":
      playTone(ctx, 523.25, 659.25, 0.11, "triangle", 0.09);
      playTone(ctx, 783.99, 987.77, 0.14, "triangle", 0.09, 0.08);
      break;
    case "uno_catch":
      playTone(ctx, 640, 320, 0.12, "square", 0.08);
      playTone(ctx, 480, 220, 0.16, "square", 0.08, 0.09);
      break;
    case "reverse":
      playTone(ctx, 330, 520, 0.11, "sine", 0.07);
      playTone(ctx, 520, 330, 0.1, "sine", 0.06, 0.07);
      break;
    case "victory":
      playTone(ctx, 523.25, 523.25, 0.12, "triangle", 0.09, 0);
      playTone(ctx, 659.25, 659.25, 0.12, "triangle", 0.09, 0.1);
      playTone(ctx, 783.99, 1046.5, 0.24, "triangle", 0.11, 0.2);
      break;
  }
}

/**
 * Registers an external audio callback (for custom sound packs or test spies).
 * Pass `null` to restore built-in procedural Web Audio feedback.
 */
export function registerSfxHandler(handler: SfxHandler | null): void {
  customHandler = handler;
}

/** Updates and persists mute state safely in browser and test runtimes. */
export function setSfxMuted(muted: boolean): void {
  memoryMuted = muted;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SFX_MUTE_STORAGE_KEY, muted ? "1" : "0");
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/** Returns whether sound effects are currently muted. */
export function isSfxMuted(): boolean {
  if (memoryMuted !== null) return memoryMuted;
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(SFX_MUTE_STORAGE_KEY) === "1";
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return false;
}

/** Triggers a sound effect hook if audio is enabled. */
export function playSfx(event: SfxEvent): void {
  if (isSfxMuted()) return;
  if (customHandler) {
    customHandler(event);
    return;
  }
  playProceduralCue(event);
}
