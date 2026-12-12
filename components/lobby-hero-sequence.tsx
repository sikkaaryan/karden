"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  onReady?: () => void;
  onError?: () => void;
  onPlay?: () => void;
};

const STORAGE_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/karden-lobby-assets`;
const HERO_SEQUENCE = `${STORAGE_BASE}/karden-club-loop-portrait.webp`;
const HERO_POSTER = `${STORAGE_BASE}/karden-club-master-1080x1920.webp`;

/**
 * KARDEN's pre-rendered portrait hero. Both full assets are fetched and decoded
 * before the lobby boot gate is released. The poster remains the reduced-motion
 * and animation-failure fallback.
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
      const response = await fetch(url, { cache: "force-cache", credentials: "omit" });
      if (!response.ok) throw new Error(`KARDEN hero asset failed: ${response.status}`);
      // Fetch the complete object before resolving; this prevents a partial
      // first-frame display from releasing the loading screen.
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const image = new Image();
      image.decoding = "async";
      image.src = objectUrl;
      if (image.decode) await image.decode();
      else await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("KARDEN hero image decode failed"));
      });
      return objectUrl;
    };

    void (async () => {
      try {
        if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
          throw new Error("NEXT_PUBLIC_SUPABASE_URL is not configured");
        }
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
      } catch (error) {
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
