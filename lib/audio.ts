"use client";

export type AudioPreferences = { enabled: boolean; effectsVolume: number; musicVolume: number };
const STORAGE_KEY = "karden-audio-preferences";
const DEFAULTS: AudioPreferences = { enabled: true, effectsVolume: 0.35, musicVolume: 0.18 };
let context: AudioContext | null = null;

export function readAudioPreferences(): AudioPreferences {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return DEFAULTS;
    const parsed = JSON.parse(saved) as Partial<AudioPreferences>;
    return {
      enabled: parsed.enabled !== false,
      effectsVolume: Math.min(1, Math.max(0, Number(parsed.effectsVolume ?? DEFAULTS.effectsVolume))),
      musicVolume: Math.min(1, Math.max(0, Number(parsed.musicVolume ?? DEFAULTS.musicVolume))),
    };
  } catch { return DEFAULTS; }
}

export function saveAudioPreferences(prefs: AudioPreferences) {
  if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}

export function unlockKardenAudio() {
  if (typeof window === "undefined") return;
  try {
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) return;
    context ??= new AudioContextConstructor();
    if (context.state === "suspended") void context.resume().catch(() => {});
  } catch { /* Audio unlock is best-effort and never blocks gameplay. */ }
}

export function playKardenSound(kind: "card" | "success" | "tap" = "tap") {
  if (typeof window === "undefined") return;
  const prefs = readAudioPreferences();
  if (!prefs.enabled || prefs.effectsVolume <= 0) return;
  try {
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) return;
    context ??= new AudioContextConstructor();
    if (context.state === "suspended") void context.resume().catch(() => {});
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    const duration = kind === "card" ? 0.055 : kind === "success" ? 0.22 : 0.045;
    oscillator.type = kind === "card" ? "triangle" : "sine";
    oscillator.frequency.setValueAtTime(kind === "success" ? 660 : kind === "card" ? 180 : 420, now);
    if (kind === "success") oscillator.frequency.exponentialRampToValueAtTime(990, now + duration);
    filter.type = "lowpass";
    filter.frequency.value = kind === "card" ? 2400 : 4200;
    gain.gain.setValueAtTime(prefs.effectsVolume * (kind === "card" ? 0.32 : 0.18), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(filter); filter.connect(gain); gain.connect(context.destination);
    oscillator.start(now); oscillator.stop(now + duration);
  } catch { /* Audio is optional; gameplay must never depend on it. */ }
}
