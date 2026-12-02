"use client";

export type AudioPreferences = { enabled: boolean; effectsVolume: number; musicVolume: number; ambientMusic: boolean };
const STORAGE_KEY = "karden-audio-preferences";
const DEFAULTS: AudioPreferences = { enabled: true, effectsVolume: 0.35, musicVolume: 0.18, ambientMusic: false };
let context: AudioContext | null = null;
let ambientNodes: OscillatorNode[] = [];
let ambientGain: GainNode | null = null;

function getAudioContext() {
  if (typeof window === "undefined" || !window.AudioContext) return null;
  context ??= new window.AudioContext();
  return context;
}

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
      ambientMusic: parsed.ambientMusic === true,
    };
  } catch { return DEFAULTS; }
}

export function saveAudioPreferences(prefs: AudioPreferences) {
  if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  syncAmbientMusic(prefs);
}

function stopAmbientMusic() {
  for (const node of ambientNodes) {
    try { node.stop(); node.disconnect(); } catch { /* Already stopped. */ }
  }
  ambientNodes = [];
  ambientGain?.disconnect();
  ambientGain = null;
}

function syncAmbientMusic(prefs: AudioPreferences) {
  const audio = getAudioContext();
  if (!audio) return;
  if (!prefs.enabled || !prefs.ambientMusic || prefs.musicVolume <= 0) {
    stopAmbientMusic();
    return;
  }
  if (audio.state === "suspended") void audio.resume().catch(() => {});
  if (!ambientGain) {
    const master = audio.createGain();
    master.gain.value = 0;
    master.connect(audio.destination);
    ambientGain = master;
    // Original, generated ambient chord; no recorded or third-party music.
    for (const [frequency, level] of [[110, 0.42], [164.81, 0.25], [220, 0.12]] as const) {
      const oscillator = audio.createOscillator();
      const voice = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      voice.gain.value = level;
      oscillator.connect(voice);
      voice.connect(master);
      oscillator.start();
      ambientNodes.push(oscillator);
    }
  }
  const now = audio.currentTime;
  ambientGain.gain.cancelScheduledValues(now);
  ambientGain.gain.setTargetAtTime(prefs.musicVolume * 0.045, now, 0.8);
}

export function setKardenAmbientMusic(enabled: boolean) {
  const prefs = readAudioPreferences();
  saveAudioPreferences({ ...prefs, ambientMusic: enabled });
}

export function unlockKardenAudio() {
  if (typeof window === "undefined") return;
  try {
    const audio = getAudioContext();
    if (!audio) return;
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    syncAmbientMusic(readAudioPreferences());
  } catch { /* Audio unlock is best-effort and never blocks gameplay. */ }
}

export function playKardenSound(kind: "card" | "success" | "tap" = "tap") {
  if (typeof window === "undefined") return;
  const prefs = readAudioPreferences();
  if (!prefs.enabled || prefs.effectsVolume <= 0) return;
  try {
    const audio = getAudioContext();
    if (!audio) return;
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    const now = audio.currentTime;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const filter = audio.createBiquadFilter();
    const duration = kind === "card" ? 0.055 : kind === "success" ? 0.22 : 0.045;
    oscillator.type = kind === "card" ? "triangle" : "sine";
    oscillator.frequency.setValueAtTime(kind === "success" ? 660 : kind === "card" ? 180 : 420, now);
    if (kind === "success") oscillator.frequency.exponentialRampToValueAtTime(990, now + duration);
    filter.type = "lowpass";
    filter.frequency.value = kind === "card" ? 2400 : 4200;
    gain.gain.setValueAtTime(prefs.effectsVolume * (kind === "card" ? 0.32 : 0.18), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(filter); filter.connect(gain); gain.connect(audio.destination);
    oscillator.start(now); oscillator.stop(now + duration);
  } catch { /* Audio is optional; gameplay must never depend on it. */ }
}
