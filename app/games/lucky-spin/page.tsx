"use client";

import Link from "next/link";
import "./lucky-spin.css";
import { Celebration } from "@/components/celebration";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CalendarDays, Check, Coins, Info, RotateCw, Sparkles, Spade, X } from "lucide-react";
import { ensureGuest, supabase } from "@/lib/supabase";
import { playKardenSound } from "@/lib/audio";

type SpinState = { balance: number; used: number; remaining: number; date: string };
type PrizeKey = "none" | "1000" | "5000" | "10000" | "50000";
type SpinResult = { prize: PrizeKey; reward: number; balance: number; used: number; remaining: number; date: string };
const prizes: { key: PrizeKey; label: string; short: string; chance: number; color: string }[] = [
  { key: "none", label: "No Prize", short: "NO PRIZE", chance: 40, color: "#25272b" },
  { key: "1000", label: "1,000", short: "1,000", chance: 25, color: "#1260a1" },
  { key: "5000", label: "5,000", short: "5,000", chance: 18, color: "#16833d" },
  { key: "10000", label: "10,000", short: "10,000", chance: 12, color: "#7026a9" },
  { key: "50000", label: "50,000", short: "50,000", chance: 5, color: "#a21f32" },
];
const money = (n: number) => Number(n || 0).toLocaleString("en-IN");
const midpoint: Record<PrizeKey, number> = { none: 36, "1000": 108, "5000": 180, "10000": 252, "50000": 324 };
const prizeName = (key: PrizeKey) => prizes.find(p => p.key === key)?.label ?? "No Prize";

export default function LuckySpinPage() {
  const [state, setState] = useState<SpinState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<SpinResult | null>(null);
  const [rotation, setRotation] = useState(0);
  const [showInfo, setShowInfo] = useState(false);
  const [ready, setReady] = useState(false);
  const spinTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    const { data, error } = await supabase().rpc("karden_lucky_spin_snapshot");
    if (error) throw error;
    setState(data as SpinState);
  }, []);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        await ensureGuest();
        const { data, error } = await supabase().rpc("karden_lucky_spin_snapshot");
        if (error) throw error;
        if (live) setState(data as SpinState);
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : "Could not load Lucky Spin.");
      } finally {
        if (live) setReady(true);
      }
    })();
    return () => { live = false; if (spinTimer.current) clearTimeout(spinTimer.current); };
  }, []);

  const spin = async () => {
    if (busy || !state || state.remaining <= 0) return;
    setBusy(true); setError(""); setResult(null);
    try {
      // The server chooses the prize, consumes the attempt and credits the wallet atomically.
      const { data, error } = await supabase().rpc("karden_lucky_spin");
      if (error) throw error;
      const outcome = data as SpinResult;
      playKardenSound("card");
      setState({ balance: outcome.balance, used: outcome.used, remaining: outcome.remaining, date: outcome.date });
      const currentAngle = ((rotation % 360) + 360) % 360;
      const targetAngle = (360 - midpoint[outcome.prize]) % 360;
      const alignmentDelta = (targetAngle - currentAngle + 360) % 360;
      const next = rotation + 360 * 7 + alignmentDelta;
      setRotation(next);
      spinTimer.current = setTimeout(() => { setResult(outcome); setBusy(false); playKardenSound(outcome.reward > 0 ? "success" : "tap"); }, 7200);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Spin could not be completed.");
      setBusy(false);
      void refresh().catch(() => {});
    }
  };

  const gradient = "conic-gradient(from 0deg, #25272b 0deg 72deg, #1260a1 72deg 144deg, #16833d 144deg 216deg, #7026a9 216deg 288deg, #a21f32 288deg 360deg)";
  return (
    <main className="lucky-page min-h-screen text-[#f1eee6]">
      <Celebration open={!!result && result.reward > 0} title={result?.reward===50000?"JACKPOT!":"YOU WON!"} subtitle={result?`+${money(result.reward)} chips`:""} variant={result?.reward===50000?"jackpot":"round"}/>
      <div className="lucky-atmosphere" />
      <div className="relative mx-auto max-w-xl px-4 pb-8 pt-5 safe-area">
        <header className="lucky-header">
          <Link href="/" className="lucky-back" aria-label="Back to lobby"><ArrowLeft size={19} /></Link>
          <Link href="/" className="lucky-brand"><span>♠</span>KARDEN</Link>
          <div className="lucky-wallet"><Coins size={17}/><b>{state ? money(state.balance) : "—"}</b></div>
        </header>

        <section className="lucky-heading">
          <p className="eyebrow">PLAY · WIN · REPEAT</p>
          <h1 className="serif">Lucky Spin</h1>
          <p>One spin could change your chip stack.</p>
        </section>

        {error && <div className="lucky-error" role="alert">{error}</div>}

        <section className="lucky-card">
          <div className="lucky-card-top">
            <div className="lucky-game-icon"><RotateCw size={25}/></div>
            <div className="min-w-0"><h2 className="serif">The Prize Wheel</h2><p>Spin for a chance to win up to 50,000 chips</p></div>
            <span className="lucky-daily"><CalendarDays size={15}/> 5 chances daily</span>
          </div>

          <div className="lucky-wheel-wrap">
            <div className="lucky-wheel-glow" />
            <div className="lucky-pointer"><span /></div>
            <div className="lucky-wheel-rim">
              <div className={"lucky-wheel " + (busy ? "is-spinning" : "")} style={{ background: gradient, transform: `rotate(${rotation}deg)` }}>
                <div className="lucky-wheel-label label-none"><b>×</b><span>NO PRIZE</span></div>
                <div className="lucky-wheel-label label-1k"><span>1,000</span></div>
                <div className="lucky-wheel-label label-5k"><span>5,000</span></div>
                <div className="lucky-wheel-label label-10k"><span>10,000</span></div>
                <div className="lucky-wheel-label label-50k"><b>✦</b><span>50,000</span></div>
                <div className="lucky-wheel-center"><Spade size={28}/></div>
              </div>
            </div>
            <div className="lucky-wheel-stand" />
          </div>

          <button className="lucky-spin-button" disabled={!ready || busy || !state || state.remaining <= 0} onClick={() => void spin()}>
            <RotateCw size={23} className={busy ? "animate-spin" : ""}/>
            {busy ? "GOOD LUCK..." : state?.remaining === 0 ? "NO CHANCES LEFT" : "SPIN"}
          </button>
          <div className="lucky-chances">Chances left today: <b>{state ? state.remaining : "—"} / 5</b></div>
          <div className="lucky-progress" aria-label={`${state?.remaining ?? 0} of 5 chances remaining`}>
            {Array.from({ length: 5 }, (_, i) => <i key={i} className={i < (state?.remaining ?? 0) ? "available" : "used"} />)}
          </div>

          <div className="lucky-prize-table">
            <div className="lucky-table-title"><span>PRIZE</span><span>CHANCE</span></div>
            {[
              { key: "50000", chance: "5%", color: "red" },
              { key: "10000", chance: "12%", color: "purple" },
              { key: "5000", chance: "18%", color: "green" },
              { key: "1000", chance: "25%", color: "blue" },
              { key: "none", chance: "40%", color: "grey" },
            ].map(p => <div className="lucky-prize-item" key={p.key}><span className={`lucky-chip ${p.color}`}>{p.key === "none" ? "×" : "●"}</span><b>{prizeName(p.key as PrizeKey)}</b><small>{p.chance}</small></div>)}
          </div>

          <button className="lucky-info-link" onClick={() => setShowInfo(v => !v)}><Info size={14}/>{showInfo ? "Hide" : "How it works"}</button>
          {showInfo && <div className="lucky-info-copy">Each player gets 5 spins per day. Chances reset at midnight India time. The server selects each result and credits winning chips automatically. Unused chances do not carry forward.</div>}
        </section>

        <p className="lucky-footnote">VIRTUAL CHIPS ONLY · NO REAL-MONEY VALUE</p>
      </div>

      {result && <div className="lucky-modal-backdrop" role="presentation">
        <section className="lucky-result-modal" role="dialog" aria-modal="true" aria-labelledby="lucky-result-title">
          <button className="lucky-modal-close" aria-label="Close result" onClick={() => setResult(null)}><X size={19}/></button>
          <div className="lucky-result-spark"><Sparkles size={31}/></div>
          <p className="eyebrow">{result.reward > 0 ? "LUCKY YOU" : "BETTER LUCK NEXT TIME"}</p>
          <h2 id="lucky-result-title" className="serif">{result.reward > 0 ? `You Won ${money(result.reward)}!` : "No Prize This Time"}</h2>
          {result.reward > 0 ? <div className="lucky-result-coins"><Coins size={34}/><b>+{money(result.reward)} chips</b></div> : <p className="lucky-no-prize">The wheel had other plans. Your next spin is waiting.</p>}
          <div className="lucky-result-balance">Wallet balance <b>{money(result.balance)}</b></div>
          <button className="lucky-result-ok" onClick={() => setResult(null)}><Check size={17}/> CONTINUE</button>
        </section>
      </div>}
    </main>
  );
}
