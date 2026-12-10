"use client";

import { ArrowRight, Crown, Spade } from "lucide-react";

export function LobbyHero3D({ onPlay }: { onPlay: () => void }) {
  return (
    <section id="lobby" className="lobby3d-hero" aria-labelledby="lobby3d-title">
      <div className="lobby3d-scene" aria-hidden="true">
        <div className="lobby3d-halo lobby3d-halo-one" />
        <div className="lobby3d-halo lobby3d-halo-two" />
        <div className="lobby3d-orbit lobby3d-orbit-one" />
        <div className="lobby3d-orbit lobby3d-orbit-two" />
        <div className="lobby3d-pedestal"><span className="lobby3d-pedestal-mark">♠</span></div>
        <div className="lobby3d-chip lobby3d-chip-one"><span>♠</span></div>
        <div className="lobby3d-chip lobby3d-chip-two"><span>♦</span></div>
        <div className="lobby3d-card lobby3d-card-left">
          <div className="lobby3d-card-face"><b>A</b><span>♠</span><small>A</small></div>
        </div>
        <div className="lobby3d-card lobby3d-card-center">
          <div className="lobby3d-card-face"><b>K</b><span>♥</span><small>K</small></div>
        </div>
        <div className="lobby3d-card lobby3d-card-right">
          <div className="lobby3d-card-face"><b>Q</b><span>♣</span><small>Q</small></div>
        </div>
        <div className="lobby3d-crown"><Crown size={34} strokeWidth={1.35} /></div>
        <div className="lobby3d-light-sweep" />
      </div>
      <div className="lobby3d-copy">
        <span className="lobby3d-kicker"><i /> THE PRIVATE CARD CLUB <i /></span>
        <h1 id="lobby3d-title">KARDEN</h1>
        <p>PLAY YOUR GAME. OWN THE TABLE.</p>
        <button type="button" className="lobby3d-play" onClick={onPlay}>
          PLAY KARDEN <ArrowRight size={17} />
        </button>
      </div>
      <div className="lobby3d-bottom-glow" aria-hidden="true" />
    </section>
  );
}
