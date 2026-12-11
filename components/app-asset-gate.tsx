"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const REQUIRED_ASSETS = [
  ...Array.from({ length: 12 }, (_, index) => `/avatars/character-${String(index + 1).padStart(2, "0")}.webp`),
  "/lobby/blackjack.WEBP",
  "/lobby/karden.WEBP",
  "/lobby/lucky.WEBP",
  "/lobby/rock-paper-scissors.WEBP",
  "/lobby/slot.WEBP",
  "/lobby/teenpatti.WEBP",
  "/lobby/tic-tac-toe.WEBP",
  "/lobby/uno.WEBP",
  "/lobby/wordle.WEBP",
];

function loadImage(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      if (typeof image.decode === "function") {
        image.decode().then(() => resolve()).catch(() => resolve());
      } else resolve();
    };
    image.onerror = () => reject(new Error(`Unable to load ${src}`));
    image.src = src;
    if (image.complete && image.naturalWidth > 0) resolve();
  });
}

export function AppAssetGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (pathname !== "/") {
      setReady(true);
      return;
    }

    let cancelled = false;
    setReady(false);
    setProgress(0);
    setFailed(0);

    const preload = async () => {
      let completed = 0;
      let failures = 0;
      await Promise.all(REQUIRED_ASSETS.map(async (src) => {
        let loaded = false;
        for (let attempt = 0; attempt < 3 && !loaded; attempt += 1) {
          try {
            await loadImage(src);
            loaded = true;
          } catch {
            if (attempt < 2) await new Promise((resolve) => window.setTimeout(resolve, 350 * (attempt + 1)));
          }
        }
        if (!loaded) failures += 1;
        completed += 1;
        if (!cancelled) {
          setProgress(Math.round((completed / REQUIRED_ASSETS.length) * 100));
          setFailed(failures);
        }
      }));
      if (!cancelled) setReady(true);
    };

    void preload();
    return () => { cancelled = true; };
  }, [pathname]);

  if (pathname !== "/" || ready) return <>{children}</>;

  return (
    <main
      aria-label="Loading KARDEN"
      aria-live="polite"
      className="fixed inset-0 z-[9999] grid min-h-[100svh] place-items-center overflow-hidden bg-[#050907] px-7 text-[#f1eee6]"
      style={{ backgroundImage: "radial-gradient(ellipse at 50% 38%, #163d2b 0%, #09170f 48%, #050907 100%)" }}
    >
      <div className="w-full max-w-xs text-center">
        <div className="mx-auto mb-7 grid h-20 w-20 place-items-center rounded-[26px] border border-[#d7bd83]/50 bg-[#c9a96e]/10 shadow-[0_0_55px_rgba(201,169,110,.16)]">
          <span className="font-serif text-5xl text-[#e5cb91]">♠</span>
        </div>
        <p className="text-[10px] tracking-[.42em] text-[#c9a96e]">PRIVATE GAME CLUB</p>
        <h1 className="mt-3 font-serif text-4xl tracking-[.18em] text-[#f0dfb9]">KARDEN</h1>
        <p className="mt-3 text-xs tracking-[.12em] text-[#c7c0ae]/75">Preparing your game club</p>
        <div className="mt-9 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-[#92703b] via-[#e5cb91] to-[#b48b4e] transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
        <div className="mt-3 flex items-center justify-between text-[10px] tracking-[.16em] text-[#c9a96e]/80">
          <span>{progress < 100 ? "LOADING GAME ASSETS" : failed ? "CHECKING ASSETS" : "READY"}</span>
          <span>{progress}%</span>
        </div>
        <p className="mt-6 text-[10px] leading-relaxed text-[#b8b09e]/55">
          Loading the lobby artwork and player avatars before you enter.
          {failed > 0 ? ` ${failed} asset(s) could not be loaded after retries.` : ""}
        </p>
      </div>
    </main>
  );
}
