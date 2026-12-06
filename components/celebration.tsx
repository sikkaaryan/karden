"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, Trophy } from "lucide-react";
import { playKardenSound } from "@/lib/audio";

type CelebrationProps = {
  open: boolean;
  title: string;
  subtitle?: string;
  draw?: boolean;
};

const CELEBRATION_DURATION_MS = 5_000;
const CELEBRATION_EXIT_MS = 500;

export function Celebration({ open, title, subtitle, draw = false }: CelebrationProps) {
  const wasOpen = useRef(false);
  const [visible, setVisible] = useState(open);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      setExiting(false);
      wasOpen.current = false;
      return;
    }

    setVisible(true);
    setExiting(false);
    if (!wasOpen.current) playKardenSound(draw ? "tap" : "success");
    wasOpen.current = true;

    const dismissTimeout = window.setTimeout(() => {
      setExiting(true);
    }, CELEBRATION_DURATION_MS);
    const unmountTimeout = window.setTimeout(() => {
      setVisible(false);
    }, CELEBRATION_DURATION_MS + CELEBRATION_EXIT_MS);

    return () => {
      window.clearTimeout(dismissTimeout);
      window.clearTimeout(unmountTimeout);
    };
  }, [open, draw]);

  if (!open || !visible) return null;

  return (
    <div
      className="karden-celebration"
      aria-live="polite"
      aria-atomic="true"
      style={{
        opacity: exiting ? 0 : 1,
        transition: `opacity ${CELEBRATION_EXIT_MS}ms ease-out`,
      }}
    >
      <div className="karden-celebration__glow" aria-hidden="true" />
      <section
        className="karden-celebration__card"
        role="status"
        style={{
          transform: exiting ? "translateY(8px) scale(.96)" : undefined,
          transition: `transform ${CELEBRATION_EXIT_MS}ms ease-in, opacity ${CELEBRATION_EXIT_MS}ms ease-in`,
          opacity: exiting ? 0 : 1,
        }}
      >
        <div className="karden-celebration__icon" aria-hidden="true">
          {draw ? <Sparkles size={27} /> : <Trophy size={29} />}
        </div>
        <p className="karden-celebration__eyebrow">{draw ? "WELL PLAYED" : "VICTORY"}</p>
        <h2>{title}</h2>
        {subtitle && <p className="karden-celebration__subtitle">{subtitle}</p>}
        <div className="karden-celebration__confetti" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></div>
      </section>
    </div>
  );
}
