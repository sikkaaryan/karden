"use client";

export type AudioPreferences = {
  enabled: boolean;
  effectsVolume: number;
  musicVolume: number;
  ambientMusic: boolean;
};

const STORAGE_KEY = "karden-audio-preferences-v2";
const LEGACY_STORAGE_KEY = "karden-audio-preferences";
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
let audioUnlocked = false;
let lobbyStopTimer: ReturnType<typeof setTimeout> | null = null;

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
    const current = window.localStorage.getItem(STORAGE_KEY);
    const legacy = current ? null : window.localStorage.getItem(LEGACY_STORAGE_KEY);
    const saved = current ?? legacy;
    if (!saved) return DEFAULTS;
    const parsed = JSON.parse(saved) as Partial<AudioPreferences>;
    const preferences: AudioPreferences = {
      enabled: parsed.enabled !== false,
      effectsVolume: clampVolume(parsed.effectsVolume, DEFAULTS.effectsVolume),
      musicVolume: clampVolume(parsed.musicVolume, DEFAULTS.musicVolume),
      // Migrate older installations that had ambient music disabled by default.
      ambientMusic: current ? parsed.ambientMusic === true : true,
    };
    if (legacy) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    return preferences;
  } catch {
    return DEFAULTS;
  }
}

let sceneMusic: HTMLAudioElement | null = null;
let sceneTrack = "";
let musicFadeTimer: ReturnType<typeof setInterval> | null = null;
let victoryTimer: ReturnType<typeof setTimeout> | null = null;

function fadeStopSceneMusic() {
  if (!sceneMusic) return;
  const old = sceneMusic;
  if (musicFadeTimer) clearInterval(musicFadeTimer);
  const initial = old.volume;
  const started = Date.now();
  musicFadeTimer = setInterval(() => {
    const progress = Math.min(1, (Date.now() - started) / 500);
    old.volume = Math.max(0, initial * (1 - progress));
    if (progress >= 1) {
      if (musicFadeTimer) clearInterval(musicFadeTimer);
      musicFadeTimer = null;
      old.pause();
      old.src = "";
      if (sceneMusic === old) { sceneMusic = null; sceneTrack = ""; }
    }
  }, 40);
}

function playSceneMusic(src: string, volume: number, loop = true) {
  if (typeof window === "undefined" || !audioUnlocked || volume <= 0) return;
  if (sceneMusic && sceneTrack === src) {
    sceneMusic.volume = Math.min(1, Math.max(0, volume));
    if (sceneMusic.paused) void sceneMusic.play().catch(() => {});
    return;
  }
  if (musicFadeTimer) { clearInterval(musicFadeTimer); musicFadeTimer = null; }
  if (sceneMusic) {
    const previous = sceneMusic;
    previous.pause();
    previous.src = "";
  }
  const player = new Audio(src);
  player.preload = "auto";
  player.loop = loop;
  player.volume = 0;
  player.addEventListener("ended", () => {
    if (sceneMusic === player) { sceneMusic = null; sceneTrack = ""; }
  });
  sceneMusic = player;
  sceneTrack = src;
  void player.play().then(() => {
    const target = Math.min(1, Math.max(0, volume));
    const started = Date.now();
    const fade = setInterval(() => {
      const progress = Math.min(1, (Date.now() - started) / 700);
      if (sceneMusic !== player) { clearInterval(fade); return; }
      player.volume = target * progress;
      if (progress >= 1) clearInterval(fade);
    }, 40);
  }).catch(() => {
    // Browser autoplay policies may defer playback until the next user gesture.
  });
}

function stopAmbientMusic() { fadeStopSceneMusic(); }

function syncAmbientMusic(prefs: AudioPreferences) {
  if (!prefs.enabled || !prefs.ambientMusic || prefs.musicVolume <= 0) {
    fadeStopSceneMusic();
    return;
  }
  const path = window.location.pathname.toLowerCase();
  const isMiniGame = path.includes("mini") || path.includes("wordle") ||
    path.includes("tic-tac") || path.includes("tic_tac") ||
    path.includes("slots") || path.includes("spin") || path.includes("rock-paper");
  playSceneMusic(
    isMiniGame ? "/audio/minigames-m1.mp3" : "/audio/gameplay-g2.mp3",
    prefs.musicVolume
  );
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
  syncKardenAudioForRoute();
}

export function syncKardenAudioForRoute() {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  const prefs = readAudioPreferences();
  if (path === "/") {
    syncAmbientMusic({ ...prefs, ambientMusic: false });
    if (audioUnlocked && prefs.enabled) startKardenLobbyMusic();
    else stopKardenLobbyMusic();
    return;
  }
  stopKardenLobbyMusic();
  if (path.startsWith("/games/") || path.startsWith("/room/")) syncAmbientMusic(prefs);
  else syncAmbientMusic({ ...prefs, ambientMusic: false });
}

export function unlockKardenAudio() {
  if (typeof window === "undefined") return;
  try {
    const audio = getAudioContext();
    if (!audio) return;
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    audioUnlocked = true;
    // Start only the soundtrack appropriate to the active scene after a real gesture.
    syncKardenAudioForRoute();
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
    if (kind === "win") {\n      playKardenVictoryMusic();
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
        if (typeof envelope.gain.linearRampToValueAtTime === "function") envelope.gain.linearRampToValueAtTime(prefs.effectsVolume * 0.2, now + note.at + 0.025);
        else envelope.gain.setValueAtTime(prefs.effectsVolume * 0.2, now + note.at + 0.025);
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


// Lobby soundtrack uses the selected original MP3, independent from in-game music.
const LOBBY_MUSIC_KEY = "karden-lobby-music";
const LOBBY_MUSIC_DEFAULT_VOLUME = 0.3;

export function readLobbyMusicVolume() {
  if (typeof window === "undefined") return LOBBY_MUSIC_DEFAULT_VOLUME;
  const saved = Number(window.localStorage.getItem(LOBBY_MUSIC_KEY));
  return Number.isFinite(saved) && window.localStorage.getItem(LOBBY_MUSIC_KEY) !== null
    ? Math.min(1, Math.max(0, saved))
    : LOBBY_MUSIC_DEFAULT_VOLUME;
}

export function setLobbyMusicVolume(value: number) {
  const volume = Math.min(1, Math.max(0, Number(value) || 0));
  if (typeof window !== "undefined") window.localStorage.setItem(LOBBY_MUSIC_KEY, String(volume));
  if (typeof window !== "undefined" && window.location.pathname === "/" && audioUnlocked && readAudioPreferences().enabled) {
    if (volume <= 0) fadeStopSceneMusic();
    else playSceneMusic("/audio/lobby-l1.mp3", volume);
  }
}

export function stopKardenLobbyMusic() {
  fadeStopSceneMusic();
}

export function startKardenLobbyMusic() {
  if (typeof window === "undefined" || !readAudioPreferences().enabled || !audioUnlocked) return;
  playSceneMusic("/audio/lobby-l1.mp3", readLobbyMusicVolume());
}

export function playKardenVictoryMusic() {
  if (typeof window === "undefined" || !readAudioPreferences().enabled || !audioUnlocked) return;
  if (victoryTimer) clearTimeout(victoryTimer);
  const prefs = readAudioPreferences();
  playSceneMusic("/audio/victory-w1.mp3", prefs.musicVolume, false);
  // Return to the correct scene soundtrack after the victory cue finishes.
  victoryTimer = window.setTimeout(() => {
    victoryTimer = null;
    syncKardenAudioForRoute();
  }, 345000);
}
