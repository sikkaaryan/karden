"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  onReady?: () => void;
  onError?: () => void;
  onPlay?: () => void;
};

const HERO_SEQUENCE = "/lobby/hero-sequence/karden-club-loop-4k-2160x3840.webp";
const HERO_POSTER = "/lobby/hero-sequence/karden-club-master-4k-2160x3840.webp";

/**
 * Fetches the complete poster and animated WebP before releasing the lobby
 * boot gate. The poster is retained for reduced-motion and failure fallback.
 */
export function LobbyHeroSequence({ onReady, onError, onPlay }: Props) {
  const callbacks = useRef({ onReady, onError });
  callbacks.current = { onReady, onError };
  const [sequenceReady, setSequenceReady] = useState(false);
  const [sequenceFailed, setSequenceFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [sequenceUrl, setSequenceUrl] = useState<string | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    let active = true;
    let posterObjectUrl: string | null = null;
    let sequenceObjectUrl: string | null = null;

    const fetchAndDecode = async (url: string) => {
      const response = await fetch(url, { cache: "force-cache", credentials: "same-origin" });
      if (!response.ok) throw new Error(`KARDEN hero asset failed: ${response.status}`);
      // blob() resolves only after the complete asset has downloaded.
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const image = new Image();
      image.decoding = "async";
      image.src = objectUrl;
      if (image.decode) {
        await image.decode();
      } else {
        await new Promise<void>((resolve, reject) => {
          image.onload = () => resolve();
          image.onerror = () => reject(new Error("KARDEN hero image decode failed"));
        });
      }
      return objectUrl;
    };

    void (async () => {
      try {
        posterObjectUrl = await fetchAndDecode(HERO_POSTER);
        if (!reducedMotion) sequenceObjectUrl = await fetchAndDecode(HERO_SEQUENCE);
        if (!active) {
          if (posterObjectUrl) URL.revokeObjectURL(posterObjectUrl);
          if (sequenceObjectUrl) URL.revokeObjectURL(sequenceObjectUrl);
          return;
        }
        setPosterUrl(posterObjectUrl);
        setSequenceUrl(sequenceObjectUrl);
        setSequenceReady(true);
        callbacks.current.onReady?.();
      } catch {
        if (!active) return;
        if (posterObjectUrl) URL.revokeObjectURL(posterObjectUrl);
        if (sequenceObjectUrl) URL.revokeObjectURL(sequenceObjectUrl);
        setSequenceFailed(true);
        callbacks.current.onError?.();
      }
    })();

    return () => {
      active = false;
      if (posterObjectUrl) URL.revokeObjectURL(posterObjectUrl);
      if (sequenceObjectUrl) URL.revokeObjectURL(sequenceObjectUrl);
    };
  }, [reducedMotion]);

  const activeImage = !sequenceFailed && sequenceReady && !reducedMotion
    ? sequenceUrl
    : posterUrl;

  return (
    <section className="karden-sequence-hero" aria-label="KARDEN private card club">
      <div className="karden-sequence-visual">
        {activeImage && (
          <img
            className="karden-sequence-image"
            src={activeImage}
            alt="KARDEN's emerald and gold private card club, with a crystal chandelier and poker table"
            fetchPriority="high"
            decoding="async"
          />
        )}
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
