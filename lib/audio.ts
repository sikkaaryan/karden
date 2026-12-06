"use client";

export type AudioPreferences = {
  enabled: boolean;
  effectsVolume: number;
  musicVolume: number;
  ambientMusic: boolean;
};

const STORAGE_KEY = "karden-audio-preferences";
const DEFAULTS: AudioPreferences = {
  enabled: true,
  effectsVolume: 0.35,
  musicVolume: 0.3,
  ambientMusic: true,
};

let context: AudioContext | null = null;
let ambientNodes: OscillatorNode[] = [];
let ambientGain: GainNode | null = null;
let ambientStopTimer: ReturnType<typeof setTimeout> | null = null;
let ambientSequenceTimer: ReturnType<typeof setInterval> | null = null;
let ambientSequenceStep = 0;

function clampVolume(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : fallback;
}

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
      effectsVolume: clampVolume(parsed.effectsVolume, DEFAULTS.effectsVolume),
      musicVolume: clampVolume(parsed.musicVolume, DEFAULTS.musicVolume),
      ambientMusic: parsed.ambientMusic === true,
    };
  } catch {
    return DEFAULTS;
  }
}

function stopAmbientMusic() {
  if (ambientStopTimer) clearTimeout(ambientStopTimer);
  ambientStopTimer = null;
  if (ambientSequenceTimer) clearInterval(ambientSequenceTimer);
  ambientSequenceTimer = null;
  ambientSequenceStep = 0;
  for (const node of ambientNodes) {
    try {
      node.stop();
      node.disconnect();
    } catch {
      // The oscillator may already have stopped during a rapid toggle.
    }
  }
  ambientNodes = [];
  ambientGain?.disconnect();
  ambientGain = null;
}

function syncAmbientMusic(prefs: AudioPreferences) {
  const audio = getAudioContext();
  if (!audio) return;
  if (ambientStopTimer) {
    clearTimeout(ambientStopTimer);
    ambientStopTimer = null;
  }

  if (!prefs.enabled || !prefs.ambientMusic || prefs.musicVolume <= 0) {
    if (!ambientGain) return;
    const now = audio.currentTime;
    ambientGain.gain.cancelScheduledValues(now);
    ambientGain.gain.setTargetAtTime(0, now, 0.12);
    ambientStopTimer = setTimeout(stopAmbientMusic, 650);
    return;
  }

  if (audio.state === "suspended") void audio.resume().catch(() => {});
  if (!ambientGain) {
    const master = audio.createGain();
    master.gain.value = 0;
    master.connect(audio.destination);
    ambientGain = master;

    // Original ambient bed: a soft sustained chord plus a slow pentatonic
    // motif. Everything is synthesised locally; there are no bundled tracks.
    for (const [frequency, level] of [[110, 0.12], [164.81, 0.075], [220, 0.04]] as const) {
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
    const motif = [440, 523.25, 659.25, 523.25, 392, 493.88, 587.33, 493.88];
    ambientSequenceTimer = setInterval(() => {
      if (!ambientGain || audio.state !== "running") return;
      const now = audio.currentTime;
      const note = audio.createOscillator();
      const envelope = audio.createGain();
      note.type = "triangle";
      note.frequency.setValueAtTime(motif[ambientSequenceStep % motif.length], now);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.linearRampToValueAtTime(0.09, now + 0.08);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      note.connect(envelope);
      envelope.connect(master);
      note.start(now);
      note.stop(now + 1.2);
      note.onended = () => { note.disconnect(); envelope.disconnect(); };
      ambientSequenceStep += 1;
    }, 1350);
  }

  const now = audio.currentTime;
  ambientGain.gain.cancelScheduledValues(now);
  ambientGain.gain.setTargetAtTime(prefs.musicVolume * 0.42, now, 1.1);
}

export function saveAudioPreferences(prefs: AudioPreferences) {
  const normalized: AudioPreferences = {
    enabled: prefs.enabled !== false,
    effectsVolume: clampVolume(prefs.effectsVolume, DEFAULTS.effectsVolume),
    musicVolume: clampVolume(prefs.musicVolume, DEFAULTS.musicVolume),
    ambientMusic: prefs.ambientMusic === true,
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  }
  syncAmbientMusic(normalized);
}

export function unlockKardenAudio() {
  if (typeof window === "undefined") return;
  try {
    const audio = getAudioContext();
    if (!audio) return;
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    // Resume previously opted-in ambient audio only after a real browser gesture.
    syncAmbientMusic(readAudioPreferences());
  } catch {
    // Audio unlock is best-effort and never blocks gameplay.
  }
}

export function playKardenSound(kind: "card" | "success" | "win" | "tap" = "tap") {
  if (typeof window === "undefined") return;
  const prefs = readAudioPreferences();
  if (!prefs.enabled || prefs.effectsVolume <= 0) return;
  try {
    const audio = getAudioContext();
    if (!audio) return;
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    const now = audio.currentTime;
    if (kind === "win") {
      // Original four-note victory fanfare, synthesized locally (no external asset).
      const notes = [
        { frequency: 523.25, at: 0, duration: 0.24 },
        { frequency: 659.25, at: 0.16, duration: 0.24 },
        { frequency: 783.99, at: 0.32, duration: 0.28 },
        { frequency: 1046.5, at: 0.52, duration: 0.62 },
      ];
      for (const note of notes) {
        const voice = audio.createOscillator();
        const envelope = audio.createGain();
        const tone = audio.createBiquadFilter();
        voice.type = "triangle";
        voice.frequency.setValueAtTime(note.frequency, now + note.at);
        tone.type = "lowpass";
        tone.frequency.value = 3200;
        envelope.gain.setValueAtTime(0.0001, now + note.at);
        envelope.gain.linearRampToValueAtTime(prefs.effectsVolume * 0.2, now + note.at + 0.025);
        envelope.gain.setValueAtTime(prefs.effectsVolume * 0.2, now + note.at + note.duration * 0.55);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + note.at + note.duration);
        voice.connect(tone);
        tone.connect(envelope);
        envelope.connect(audio.destination);
        voice.start(now + note.at);
        voice.stop(now + note.at + note.duration + 0.02);
      }
      return;
    }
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
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  } catch {
    // Audio is optional; gameplay must never depend on it.
  }
}
