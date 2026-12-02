"use client";

import { useEffect, useRef } from "react";
import { Sparkles, Trophy } from "lucide-react";
import { playKardenSound } from "@/lib/audio";

type CelebrationProps = {
  open: boolean;
  title: string;
  subtitle?: string;
  draw?: boolean;
};

export function Celebration({ open, title, subtitle, draw = false }: CelebrationProps) {
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) playKardenSound(draw ? "tap" : "success");
    wasOpen.current = open;
  }, [open, draw]);

  if (!open) return null;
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
