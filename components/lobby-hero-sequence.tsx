"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  onReady?: () => void;
  onError?: () => void;
  onPlay?: () => void;
};

const HERO_SEQUENCE = "/lobby/hero-sequence/karden-club-loop.webp";
const HERO_POSTER = "/lobby/hero-sequence/karden-club-master.webp";

/**
 * Cinematic pre-rendered lobby hero.
 * The animated WebP is decoded before the lobby is released from its boot screen.
 * The poster is retained for reduced-motion and decode-failure fallback.
 */
export function LobbyHeroSequence({ onReady, onError, onPlay }: Props) {
  const imageRef = useRef<HTMLImageElement>(null);
  const callbacks = useRef({ onReady, onError });
  callbacks.current = { onReady, onError };
  const [sequenceReady, setSequenceReady] = useState(false);
  const [sequenceFailed, setSequenceFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    let active = true;
    const decode = async (src: string) => {
      const image = new Image();
      image.decoding = "async";
      image.src = src;
      if (image.decode) await image.decode();
      else await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error(`Unable to load ${src}`));
      });
      return image;
    };

    void (async () => {
      try {
        // Decode the poster first so a usable hero is ready before animation playback.
        await decode(HERO_POSTER);
        if (!reducedMotion) await decode(HERO_SEQUENCE);
        if (!active) return;
        setSequenceReady(true);
        callbacks.current.onReady?.();
      } catch {
        if (!active) return;
        setSequenceFailed(true);
        callbacks.current.onError?.();
      }
    })();

    return () => { active = false; };
  }, [reducedMotion]);

  return (
    <section className="karden-sequence-hero" aria-label="KARDEN private card club">
      <div className="karden-sequence-visual">
        <img
          ref={imageRef}
          className={`karden-sequence-image ${sequenceReady && !reducedMotion && !sequenceFailed ? "is-animated" : ""}`}
          src={sequenceReady && !reducedMotion && !sequenceFailed ? HERO_SEQUENCE : HERO_POSTER}
          alt="An emerald and gold private poker club with a chandelier and a poker table"
          fetchPriority="high"
          decoding="async"
          onError={() => {
            if (!sequenceFailed) {
              setSequenceFailed(true);
              callbacks.current.onError?.();
            }
          }}
        />
        <div className="karden-sequence-vignette" />
      </div>
      <div className="karden-sequence-brand">
        <div className="karden-sequence-overline">THE PRIVATE CARD CLUB</div>
        <h1>KARDEN</h1>
        <p>PLAY YOUR GAME. OWN THE TABLE.</p>
        <button type="button" onClick={onPlay} className="karden-sequence-cta">
          PLAY NOW <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  );
}
