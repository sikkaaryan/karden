"use client";

import { useEffect, useRef, useState } from "react";
import { Crown, Sparkles, Trophy } from "lucide-react";
import { playKardenSound } from "@/lib/audio";

type CelebrationVariant = "round" | "match" | "jackpot" | "draw" | "result";
type CelebrationProps = {
  open: boolean;
  title: string;
  subtitle?: string;
  draw?: boolean;
  variant?: CelebrationVariant;
};

const PARTICLE_COUNT = 18;
const DURATIONS: Record<CelebrationVariant, number> = {
  round: 2_300,
  match: 3_200,
  jackpot: 3_600,
  draw: 2_000,
  result: 1_800,
};

export function Celebration({
  open,
  title,
  subtitle,
  draw = false,
  variant,
}: CelebrationProps) {
  const wasOpen = useRef(false);
  const [visible, setVisible] = useState(open);
  const [exiting, setExiting] = useState(false);
  const kind: CelebrationVariant = draw ? "draw" : variant ?? "round";
  const duration = DURATIONS[kind];

  useEffect(() => {
    if (!open) {
      setVisible(false);
      setExiting(false);
      wasOpen.current = false;
      return;
    }

    setVisible(true);
    setExiting(false);
    if (!wasOpen.current) {
      if (kind === "result" || kind === "draw") playKardenSound("tap");
      else playKardenSound("win");
    }
    wasOpen.current = true;

    const exitTimer = window.setTimeout(() => setExiting(true), duration - 260);
    const hideTimer = window.setTimeout(() => setVisible(false), duration);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(hideTimer);
    };
  }, [open, kind, duration]);

  if (!open || !visible) return null;

  const Icon = kind === "draw" ? Sparkles : kind === "jackpot" || kind === "match" ? Crown : kind === "result" ? Sparkles : Trophy;

  return (
    <div
      className={`karden-celebration karden-celebration--${kind}${exiting ? " is-exiting" : ""}`}
      aria-live="polite"
      aria-atomic="true"
    >
      <div className="karden-celebration__toast" role="status">
        <span className="karden-celebration__icon" aria-hidden="true"><Icon size={19} strokeWidth={1.8} /></span>
        <span className="karden-celebration__copy">
          <strong>{title}</strong>
          {subtitle && <small>{subtitle}</small>}
        </span>
        <span className="karden-celebration__shine" aria-hidden="true" />
      </div>
      <div className="karden-celebration__burst" aria-hidden="true">
        {Array.from({ length: PARTICLE_COUNT }, (_, index) => <i key={index} />)}
      </div>
    </div>
  );
}
