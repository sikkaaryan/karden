"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Script from "next/script";
import { ArrowRight } from "lucide-react";

const CARD_MODEL = "https://cdn.mint.gg/owned-artifacts/2e133db3cfdab6b43ccb1a2727a77183a7b41bbeda142d55738194daa1874540";

export function LobbyHero3D({ onPlay }: { onPlay: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (reduced || e.pointerType !== "mouse" || !stage.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    stage.current.style.setProperty("--hero-x", String((e.clientX-r.left)/r.width-.5));
    stage.current.style.setProperty("--hero-y", String((e.clientY-r.top)/r.height-.5));
  }

  function reset() {
    stage.current?.style.setProperty("--hero-x", "0");
    stage.current?.style.setProperty("--hero-y", "0");
  }

  return (
    <section id="lobby" className="karden-cinematic-hero" aria-labelledby="cinematic-hero-title" onPointerMove={move} onPointerLeave={reset}>
      <Script type="module" src="https://cdn.jsdelivr.net/npm/@google/model-viewer@4.4.0/dist/model-viewer.min.js" strategy="afterInteractive" />
      <div ref={stage} className="karden-cinematic-stage" aria-hidden="true">
        <Image src="/lobby/karden.WEBP" alt="" fill sizes="(max-width: 672px) 100vw, 672px" priority className="karden-cinematic-art" />
        <div className="karden-cinematic-depth" />
        <div className="karden-cinematic-light" />
        <div className="karden-cinematic-shimmer" />
        <model-viewer
          className="karden-hero-3d-model"
          src={CARD_MODEL}
          alt="Rotating three-dimensional playing card deck"
          auto-rotate
          auto-rotate-delay="0"
          rotation-per-second="14deg"
          camera-controls
          disable-zoom
          interaction-prompt="none"
          shadow-intensity="1.1"
          exposure="1.15"
          environment-image="neutral"
          camera-orbit="18deg 70deg 2.5m"
          field-of-view="30deg"
        />
        <div className="karden-cinematic-vignette" />
      </div>
      <div className="karden-cinematic-content">
        <p className="karden-cinematic-overline">THE PRIVATE CARD CLUB</p>
        <h1 id="cinematic-hero-title">KARDEN</h1>
        <p className="karden-cinematic-tagline">PLAY YOUR GAME. OWN THE TABLE.</p>
        <button type="button" onClick={onPlay} className="karden-cinematic-cta">PLAY NOW <ArrowRight size={18} aria-hidden="true" /></button>
      </div>
    </section>
  );
}
