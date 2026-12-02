"use client";

import { useEffect } from "react";

/** Refresh a room snapshot when a player returns to the app or regains connectivity. */
export function useRoomResume(onResume: () => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let lastResumeAt = 0;
    const resume = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const now = Date.now();
      if (now - lastResumeAt < 1200) return;
      lastResumeAt = now;
      onResume();
    };
    window.addEventListener("online", resume);
    window.addEventListener("focus", resume);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("online", resume);
      window.removeEventListener("focus", resume);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [enabled, onResume]);
}
