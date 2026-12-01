"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { readAudioPreferences, saveAudioPreferences } from "@/lib/audio";

export function AudioToggle() {
  const [enabled, setEnabled] = useState(true);
  useEffect(() => { setEnabled(readAudioPreferences().enabled); }, []);
  function toggle() {
    const next = !enabled;
    const prefs = readAudioPreferences();
    saveAudioPreferences({ ...prefs, enabled: next });
    setEnabled(next);
  }
  return <button type="button" onClick={toggle} aria-label={enabled ? "Mute game sounds" : "Enable game sounds"} aria-pressed={enabled} title={enabled ? "Sound on" : "Sound off"} className="karden-icon">
    {enabled ? <Volume2 size={18}/> : <VolumeX size={18}/>}
  </button>;
}
