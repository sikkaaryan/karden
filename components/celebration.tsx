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

export function Celebration({ open, title, subtitle, draw = false }: CelebrationProps) {
  const wasOpen = useRef(false);
  const [visible, setVisible] = useState(open);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      wasOpen.current = false;
      return;
    }

    setVisible(true);
    if (!wasOpen.current) playKardenSound(draw ? "tap" : "success");
    wasOpen.current = true;

    const timeout = window.setTimeout(() => setVisible(false), CELEBRATION_DURATION_MS);
    return () => window.clearTimeout(timeout);
  }, [open, draw]);

  if (!open || !visible) return null;

  return (
    <div className="karden-celebration" aria-live="polite" aria-atomic="true">
      <div className="karden-celebration__glow" aria-hidden="true" />
      <section className="karden-celebration__card" role="status">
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
