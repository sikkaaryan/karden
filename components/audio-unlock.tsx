"use client";

import { useEffect } from "react";
import { unlockKardenAudio } from "@/lib/audio";

/**
 * Browsers such as iOS Safari may suspend Web Audio until a user gesture.
 * Unlock once on the first real interaction so later RPC-completion sounds
 * can play even though they occur after the original click handler returns.
 */
export function AudioUnlock() {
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
