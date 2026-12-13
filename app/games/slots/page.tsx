"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Coins, Sparkles, Spade, RotateCw, Info } from "lucide-react";
import { ensureGuest, supabase } from "@/lib/supabase";
import { playKardenSound } from "@/lib/audio";
import { Celebration } from "@/components/celebration";
import "./slots.css";

type Snapshot = { balance: number };
type Win = { way: number; symbol: string; count: number; payout: number; rows: number[] };
type SpinResult = { grid: string[][]; wins: Win[]; payout: number; bet: number; balance: number; winningWays: number };
const symbols = ["A", "K", "Q", "J", "10", "W"];
const payouts = [
  ["A", "500", "2,000", "5,000"], ["K", "350", "1,500", "4,000"],
  ["Q", "275", "1,000", "3,000"], ["J", "225", "750", "2,000"], ["10", "200", "500", "1,500"],
];
const money = (n: number) => Number(n || 0).toLocaleString("en-IN");
const label = (s: string) => s === "W" ? "WILD" : s;

export default function SlotsPage() {
  const [balance, setBalance] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [grid, setGrid] = useState<string[][]>(Array.from({ length: 3 }, () => Array(5).fill("?")));
  const [result, setResult] = useState<SpinResult | null>(null);
  const [error, setError] = useState("");
  const [showPaytable, setShowPaytable] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [stoppedReels, setStoppedReels] = useState(0);

  const refresh = useCallback(async () => {
    const { data, error } = await supabase().rpc("karden_slots_snapshot");
    if (error) throw error;
    setBalance(Number((data as Snapshot).balance));
  }, []);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        await ensureGuest();
        const { data, error } = await supabase().rpc("karden_slots_snapshot");
        if (error) throw error;
        if (live) setBalance(Number((data as Snapshot).balance));
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : "Could not load Slots.");
      } finally { if (live) setReady(true); }
    })();
    return () => { live = false; };
  }, []);

  const spin = async () => {
    if (busy || !ready || (balance ?? 0) < 1000) return;
    setBusy(true); setError(""); setResult(null); setReveal(false); setStoppedReels(0);
    setGrid(Array.from({ length: 3 }, () => Array(5).fill("?")));
    try {
      const { data, error } = await supabase().rpc("karden_slots_spin");
      if (error) throw error;
      const outcome = data as SpinResult;
      playKardenSound("tap");
      setBalance(outcome.balance - outcome.payout);
      const filler = Array.from({ length: 3 }, () => Array.from({ length: 5 }, () => symbols[Math.floor(Math.random() * symbols.length)]));
      setGrid(filler);
      // Roll and lock each server-result reel from left to right.
      for (let reel = 0; reel < 5; reel += 1) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 900));
        setGrid((current) => current.map((row, rowIndex) =>
          row.map((symbol, reelIndex) => reelIndex === reel ? outcome.grid[rowIndex][reel] : symbol)
        ));
        setStoppedReels(reel + 1);
        playKardenSound("card");
      }
      setReveal(true);
      setBalance(outcome.balance);
      setResult(outcome);
      if (outcome.payout > 0) playKardenSound("success");
      setBusy(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Spin could not be completed.");
      setBusy(false);
      void refresh().catch(() => {});
    }
  };

  const winningCells = new Set<string>();
  result?.wins.forEach(w => w.rows.slice(0, w.count).forEach((row, reel) => winningCells.add((row - 1) + ":" + reel)));

  return (
    <main className="slots-page min-h-screen text-[#f1eee6]">
      <Celebration open={!!result&&result.payout>0} title={result?.payout&&result.payout>=10000?"MEGA WIN!":"YOU WON!"} subtitle={result?`+${money(result.payout)} chips`:""} variant={result?.payout&&result.payout>=10000?"jackpot":"round"}/><div className="slots-ambient" />
      <div className="slots-shell">
        <header className="slots-header">
          <Link href="/" className="slots-back" aria-label="Back to lobby"><ArrowLeft size={19}/></Link>
          <Link href="/" className="slots-brand"><span>♠</span>KARDEN</Link>
          <div className="slots-wallet"><Coins size={16}/><b>{balance === null ? "—" : money(balance)}</b></div>
        </header>

        <section className="slots-title">
          <p className="eyebrow">MINI GAME · NO. 02</p>
          <h1 className="serif">Slot Machine</h1>
          <p>Five reels. 243 ways to win.</p>
        </section>

        {error && <div className="slots-error" role="alert">{error}</div>}

        <section className="slots-machine">
          <div className="slots-machine-top">
            <div><span className="slots-live-dot"/><b>THE ROYAL REELS</b></div>
            <span>3 ROWS · 5 REELS</span>
          </div>
          <div className={"slots-reel-frame " + (busy ? "is-spinning" : "")}>
            <div className="slots-reel-grid">
              {Array.from({ length: 5 }, (_, ci) => (
                <div key={ci} className={"slots-reel-column " + (busy && ci >= stoppedReels ? "is-rolling" : "is-stopped")}>
                  {grid.map((row, ri) => {
                    const symbol = row[ci];
                    const isWin = reveal && winningCells.has(ri + ":" + ci);
                    return <div key={ri + "-" + ci} className={"slots-symbol " + (symbol === "W" ? "wild" : "") + (isWin ? " is-win" : "")}>
                      <span>{symbol === "?" ? "✦" : label(symbol)}</span>
                    </div>;
                  })}
                </div>
              ))}
            </div>
            <div className="slots-reel-sheen"/>
          </div>

          <div className="slots-ways"><span>WAYS TO WIN</span><b>243</b><i/> <span>BET PER SPIN</span><b>1,000</b></div>
          <button className="slots-spin-button" disabled={!ready || busy || (balance ?? 0) < 1000} onClick={() => void spin()}>
            <RotateCw size={21} className={busy ? "animate-spin" : ""}/>{busy ? "REELS IN MOTION" : (balance ?? 0) < 1000 ? "NOT ENOUGH CHIPS" : "SPIN · 1,000"}
          </button>
          {result && result.payout > 0 && <div className="slots-win-banner" role="status" aria-live="polite"><Sparkles size={22}/><div><strong>{result.payout >= 10000 ? "MEGA WIN!" : "YOU WON!"}</strong><span>+{money(result.payout)} CHIPS</span></div><Sparkles size={22}/></div>}
          <p className="slots-footnote">VIRTUAL CHIPS ONLY · NO REAL-MONEY VALUE</p>
        </section>

        {result && <section className="slots-result">
          <div className="slots-result-head"><Sparkles size={19}/><b>{result.payout > 0 ? "WINNING SPIN" : "NO WIN THIS TIME"}</b></div>
          <div className="slots-result-total"><strong>{money(result.payout)}</strong><span>CHIPS PAID</span></div>
          <div className="slots-result-meta"><span>{result.winningWays} winning ways</span><span>Bet −1,000</span><b>Balance {money(result.balance)}</b></div>
          {result.wins.length > 0 && <div className="slots-win-list">{result.wins.map((w, i) => <div key={i}><span>{w.count} × {w.symbol} · Way {w.way}</span><b>+{money(w.payout)}</b></div>)}</div>}
        </section>}

        <section className="slots-paytable">
          <button className="slots-paytable-toggle" onClick={() => setShowPaytable(v => !v)}><span><Info size={16}/> PAYTABLE · CHIPS PER WINNING WAY</span><b>{showPaytable ? "−" : "+"}</b></button>
          {showPaytable && <div className="slots-table-wrap"><table><thead><tr><th>SYMBOL</th><th>3 OF A KIND</th><th>4 OF A KIND</th><th>5 OF A KIND</th></tr></thead><tbody>{payouts.map(row => <tr key={row[0]}><td>{row[0]}</td><td>{row[1]}</td><td>{row[2]}</td><td>{row[3]}</td></tr>)}</tbody></table><p>Wild appears as WILD on the reels and substitutes for A, K, Q, J or 10 when calculating wins. It has no separate payout.</p></div>}
        </section>

        <div className="slots-rules"><b>HOW TO WIN</b><p>Match 3, 4 or 5 symbols from the leftmost reel across adjacent reels. Each of the 243 row combinations is evaluated. Multiple winning ways add together; the highest-paying symbol is counted once per way.</p></div>
      </div>
    </main>
  );
}
