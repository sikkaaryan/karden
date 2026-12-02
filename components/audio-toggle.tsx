"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX, SlidersHorizontal, Music2 } from "lucide-react";
import { readAudioPreferences, saveAudioPreferences, type AudioPreferences } from "@/lib/audio";

export function AudioToggle() {
  const [prefs, setPrefs] = useState<AudioPreferences>({ enabled: true, effectsVolume: 0.35, musicVolume: 0.18, ambientMusic: false });
  const [open, setOpen] = useState(false);
  useEffect(() => { setPrefs(readAudioPreferences()); }, []);
  function update(next: AudioPreferences) {
    setPrefs(next);
    saveAudioPreferences(next);
  }
  return <div className="relative">
    <button type="button" onClick={() => update({ ...prefs, enabled: !prefs.enabled })} aria-label={prefs.enabled ? "Mute game sounds" : "Enable game sounds"} aria-pressed={prefs.enabled} title={prefs.enabled ? "Sound on" : "Sound off"} className="karden-icon">
      {prefs.enabled ? <Volume2 size={18}/> : <VolumeX size={18}/>}
    </button>
    <button type="button" onClick={() => setOpen(value => !value)} aria-label="Audio settings" aria-expanded={open} className="karden-icon ml-1">
      <SlidersHorizontal size={16}/>
    </button>
    {open && <section aria-label="Audio settings" className="absolute right-0 top-full z-[80] mt-2 w-64 rounded-2xl border border-[#c9a96e]/35 bg-[#0b1a12] p-4 shadow-2xl">
      <div className="mb-3 flex items-center justify-between"><b className="text-xs tracking-widest text-[#d7bd83]">AUDIO SETTINGS</b><button type="button" onClick={() => setOpen(false)} className="text-xs text-white/60">Close</button></div>
      <label className="mb-3 block text-xs text-[#d8ddd5]">Sound effects · {Math.round(prefs.effectsVolume * 100)}%
        <input aria-label="Sound effects volume" className="mt-2 block w-full accent-[#c9a96e]" type="range" min="0" max="1" step="0.05" value={prefs.effectsVolume} onChange={event => update({ ...prefs, effectsVolume: Number(event.target.value) })}/>
      </label>
      <button type="button" onClick={() => update({ ...prefs, ambientMusic: !prefs.ambientMusic })} aria-pressed={prefs.ambientMusic} className={"mb-3 flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-xs transition-colors " + (prefs.ambientMusic ? "border-[#c9a96e]/60 bg-[#c9a96e]/10 text-[#e7cf9d]" : "border-white/10 bg-white/[.03] text-[#b9bdb5]")}><span className="flex items-center gap-2"><Music2 size={15}/> Ambient music</span><span>{prefs.ambientMusic ? "ON" : "OFF"}</span></button>\n      <label className="block text-xs text-[#d8ddd5]">Music · {Math.round(prefs.musicVolume * 100)}%
        <input aria-label="Music volume" className="mt-2 block w-full accent-[#c9a96e]" type="range" min="0" max="1" step="0.05" value={prefs.musicVolume} onChange={event => update({ ...prefs, musicVolume: Number(event.target.value) })}/>
      </label>
      <p className="mt-3 text-[10px] leading-4 text-white/45">Optional original ambient tones. Starts only when you switch it on; game sounds remain independently controlled.</p>
    </section>}
  </div>;
}
