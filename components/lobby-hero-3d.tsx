"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight } from "lucide-react";

/**
 * The hero uses production raster artwork rather than SVG or CSS-drawn cards.
 * Layered image planes are animated independently, and pointer movement adds
 * subtle perspective on devices with a fine pointer.
 */
export function LobbyHero3D({ onPlay }: { onPlay: () => void }) {
  const scene = useRef<HTMLDivElement>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (reduced || e.pointerType !== "mouse" || !scene.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    scene.current.style.setProperty("--hero-x", String(x));
    scene.current.style.setProperty("--hero-y", String(y));
  }

  function reset() {
    scene.current?.style.setProperty("--hero-x", "0");
    scene.current?.style.setProperty("--hero-y", "0");
  }

  return (
    <section id="lobby" className="karden-cinematic-hero" aria-labelledby="cinematic-hero-title" onPointerMove={move} onPointerLeave={reset}>
      <div ref={scene} className="karden-cinematic-stage" aria-hidden="true">
        <Image src="/lobby/karden.WEBP" alt="" fill sizes="(max-width: 672px) 100vw, 672px" priority className="karden-cinematic-art" />
        <div className="karden-cinematic-depth" />
        <div className="karden-cinematic-light" />
        <div className="karden-cinematic-shimmer" />
        <div className="karden-cinematic-vignette" />
      </div>
      <div className="karden-cinematic-content">
        <p className="karden-cinematic-overline">THE PRIVATE CARD CLUB</p>
        <h1 id="cinematic-hero-title">KARDEN</h1>
        <p className="karden-cinematic-tagline">PLAY YOUR GAME. OWN THE TABLE.</p>
        <button type="button" onClick={onPlay} className="karden-cinematic-cta">
          PLAY NOW <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
