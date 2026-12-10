"use client";

import { useEffect, useState } from "react";
import { Music2, SlidersHorizontal, Volume2, VolumeX } from "lucide-react";
import { unlockKardenAudio, playKardenSound, readAudioPreferences, saveAudioPreferences, readLobbyMusicVolume, setLobbyMusicVolume, type AudioPreferences } from "@/lib/audio";

export function AudioToggle() {
  const [prefs, setPrefs] = useState<AudioPreferences>({
    enabled: true,
    effectsVolume: 0.35,
    musicVolume: 0.3,
    ambientMusic: true,
  });
  const [open, setOpen] = useState(false);
  const [lobbyVolume, setLobbyVolume] = useState(0.3);

  useEffect(() => {
    setPrefs(readAudioPreferences());
    setLobbyVolume(readLobbyMusicVolume());
  }, []);

  function update(next: AudioPreferences) {
    setPrefs(next);
    saveAudioPreferences(next);
  }

  return <div className="relative z-[1000] flex items-center gap-2">
    <button
      type="button"
      onClick={() => update({ ...prefs, enabled: !prefs.enabled })}
      aria-label={prefs.enabled ? "Mute all game audio" : "Enable all game audio"}
      aria-pressed={prefs.enabled}
      title={prefs.enabled ? "Audio on" : "Audio off"}
      className="lobby-audio-pill inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[#c9a96e]/65 bg-[#0b1b13] px-3 text-[10px] font-semibold tracking-[.14em] text-[#e7cf9d] shadow-[0_4px_16px_#0006] transition hover:border-[#f1d28a] hover:shadow-[0_0_18px_#c9a96e55]"
    >
      {prefs.enabled ? <Volume2 size={17}/> : <VolumeX size={17}/>}
      <span>{prefs.enabled ? "SOUND ON" : "SOUND OFF"}</span>
    </button>
    <button
      type="button"
      onClick={() => { unlockKardenAudio(); setOpen(value => !value); }}
      aria-label="Audio settings"
      aria-expanded={open}
      className="karden-icon"
    >
      <SlidersHorizontal size={16}/>
    </button>
    {open && <section aria-label="Audio settings" className="absolute right-0 top-full z-[9999] mt-2 max-h-[min(70vh,28rem)] w-64 overflow-y-auto rounded-2xl border border-[#c9a96e]/35 bg-[#0b1a12] p-4 shadow-2xl" onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
      <div className="mb-3 flex items-center justify-between">
        <b className="text-xs tracking-widest text-[#d7bd83]">AUDIO SETTINGS</b>
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-white/60">Close</button>
      </div>
      <label className="mb-3 block text-xs text-[#d8ddd5]">
        Sound effects · {Math.round(prefs.effectsVolume * 100)}%
        <input
          aria-label="Sound effects volume"
          className="mt-2 block w-full accent-[#c9a96e]"
          type="range" min="0" max="1" step="0.05"
          value={prefs.effectsVolume}
          onChange={event => update({ ...prefs, effectsVolume: Number(event.target.value) })}
        />
      </label>
      <div className="mb-3 rounded-xl border border-white/10 bg-white/[.03] p-3">
        <button
          type="button"
          onClick={() => update({ ...prefs, ambientMusic: !prefs.ambientMusic })}
          aria-label={prefs.ambientMusic ? "Disable ambient music" : "Enable ambient music"}
          aria-pressed={prefs.ambientMusic}
          className="flex w-full items-center justify-between gap-3 text-xs"
        >
          <span className="flex items-center gap-2 text-[#d8ddd5]"><Music2 size={15}/> Ambient music</span>
          <span className={prefs.ambientMusic ? "text-[#e7cf9d]" : "text-white/50"}>{prefs.ambientMusic ? "ON" : "OFF"}</span>
        </button>
        <p className="mt-2 text-[10px] leading-4 text-white/45">Gameplay soundtrack: Neon Abyss. Mini-games use Gravity Pulse. Starts after your first interaction unlocks audio.</p>
      </div>
      <label className="block text-xs text-[#d8ddd5]">
        Music · {Math.round(prefs.musicVolume * 100)}%
        <input
          aria-label="Music volume"
          className="mt-2 block w-full accent-[#c9a96e]"
          type="range" min="0" max="1" step="0.05"
          value={prefs.musicVolume}
          onChange={event => update({ ...prefs, musicVolume: Number(event.target.value) })}
        />
      </label>
      <label className="mt-3 block text-xs text-[#d8ddd5]">
        Lobby soundtrack · {Math.round(lobbyVolume * 100)}%
        <input aria-label="Lobby soundtrack volume" className="mt-2 block w-full accent-[#c9a96e]" type="range" min="0" max="1" step="0.05" value={lobbyVolume} onChange={event => { const value = Number(event.target.value); setLobbyVolume(value); setLobbyMusicVolume(value); }} />
      </label>
      <button type="button" onClick={() => playKardenSound("tap")} className="mt-3 w-full rounded-lg border border-[#c9a96e]/30 py-2 text-xs text-[#e7cf9d]">Test click sound</button>
      <p className="mt-3 text-[10px] leading-4 text-white/45">Sound effects and gameplay ambient music remain separate from the lobby soundtrack. All volumes are saved on this device.</p>
    </section>}
  </div>;
}
