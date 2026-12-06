"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { syncKardenAudioForRoute, unlockKardenAudio } from "@/lib/audio";

/** Unlock Web Audio on the first real gesture and switch soundtracks with route changes. */
export function AudioUnlock() {
  const pathname = usePathname();

  useEffect(() => {
    syncKardenAudioForRoute();
  }, [pathname]);

  useEffect(() => {
    let active = true;
    const unlock = () => {
      if (!active) return;
      active = false;
      unlockKardenAudio();
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("touchstart", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
    const options: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener("pointerdown", unlock, options);
    window.addEventListener("touchstart", unlock, options);
    window.addEventListener("keydown", unlock, true);
    return () => {
      active = false;
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("touchstart", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, []);

  return null;
}
