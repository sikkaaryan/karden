"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, Bot, CircleDollarSign, Crown, Minus, Plus, RotateCcw, ShieldCheck, Spade, Users } from "lucide-react";

type Suit = "♠" | "♥" | "♦" | "♣";
type Card = { rank: string; suit: Suit; value: number; hidden?: boolean };
type Phase = "betting" | "playing" | "dealer" | "result";
const SUITS: Suit[] = ["♠", "♥", "♦", "♣"];
const RANKS = ["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
const cardValue = (rank: string) => rank === "A" ? 11 : ["J","Q","K"].includes(rank) ? 10 : Number(rank);
const makeShoe = (): Card[] => {
  const cards: Card[] = [];
  for (let deck = 0; deck < 6; deck++) for (const suit of SUITS) for (const rank of RANKS) cards.push({ rank, suit, value: cardValue(rank) });
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards;
};
const total = (hand: Card[]) => { let sum = hand.reduce((n,c)=>n+c.value,0); let aces = hand.filter(c=>c.rank==="A").length; while(sum>21 && aces>0){sum-=10;aces--;} return sum; };
const blackjack = (hand: Card[]) => hand.length === 2 && total(hand) === 21;
const money = (n: number) => n.toLocaleString("en-IN");

function PlayingCard({ card, small = false }: { card: Card; small?: boolean }) {
  if (card.hidden) return <div className={`bj-card bj-card-back ${small ? "small" : ""}`}><Spade size={small ? 15 : 25}/></div>;
  const red = card.suit === "♥" || card.suit === "♦";
  return <div className={`bj-card ${red ? "red" : ""} ${small ? "small" : ""}`}><span className="bj-corner">{card.rank}<br/>{card.suit}</span><strong>{card.suit}</strong><span className="bj-corner bottom">{card.rank}<br/>{card.suit}</span></div>;
}

export default function BlackjackPage() {
  const [wallet, setWallet] = useState(200000);
  const [bet, setBet] = useState(1000);
  const [phase, setPhase] = useState<Phase>("betting");
  const [shoe, setShoe] = useState<Card[]>([]);
  const [hand, setHand] = useState<Card[]>([]);
  const [dealer, setDealer] = useState<Card[]>([]);
  const [message, setMessage] = useState("Place your bet to join the next hand");
  const [roundNet, setRoundNet] = useState(0);
  const playerTotal = total(hand);
  const dealerVisible = dealer.length ? total(dealer.filter(c=>!c.hidden)) : 0;
  const betChoices = [1000, 5000, 10000, 25000, 50000];
  const canPlay = phase === "playing";
  const draw = (deck: Card[]) => deck.pop() ?? makeShoe().pop()!;
  const begin = () => {
    if (bet < 1000 || bet > 50000 || bet > wallet) return;
    const next = shoe.length > 24 ? [...shoe] : makeShoe();
    const p = [draw(next), draw(next)];
    const d = [draw(next), { ...draw(next), hidden: true }];
    setShoe(next); setHand(p); setDealer(d); setWallet(v=>v-bet); setRoundNet(-bet); setPhase("playing");
    if (blackjack(p)) { settle(p,d,next); }
    else setMessage("Your turn — hit or stand");
  };
  const settle = (p: Card[], d: Card[], deck: Card[]) => {
    let dealerHand = d.map(c=>({...c,hidden:false}));
    while(total(dealerHand)<17) dealerHand = [...dealerHand, draw(deck)];
    const pt = total(p), dt = total(dealerHand);
    let payout = 0, result = "";
    if (pt>21) result = "Bust — dealer wins";
    else if (blackjack(p) && !blackjack(dealerHand)) { payout = Math.floor(bet*2.5); result = "Blackjack! You win 3:2"; }
    else if (blackjack(dealerHand) && !blackjack(p)) result = "Dealer blackjack";
    else if (dt>21 || pt>dt) { payout=bet*2; result="You win"; }
    else if (pt===dt) { payout=bet; result="Push — bet returned"; }
    else result="Dealer wins";
    setDealer(dealerHand); setWallet(v=>v+payout); setRoundNet(payout-bet); setPhase("result"); setMessage(result); setShoe([...deck]);
  };
  const hit = () => { const next=[...shoe]; const updated=[...hand,draw(next)]; setShoe(next); setHand(updated); if(total(updated)>21){settle(updated,dealer,next);} else setMessage("Choose Hit or Stand"); };
  const stand = () => settle(hand,dealer,[...shoe]);
  const reset = () => { setPhase("betting"); setHand([]); setDealer([]); setRoundNet(0); setMessage("Place your bet to join the next hand"); };
  const dealerScore = phase === "playing" ? (dealer[0] ? total([dealer[0]]) : 0) : total(dealer);
  return <main className="blackjack-page min-h-screen text-[#f4eddf]">
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-3 pb-5 pt-3 sm:px-6">
      <header className="flex items-center justify-between border-b border-[#c7a66a]/20 pb-3">
        <Link href="/" className="flex items-center gap-2 text-sm text-[#d6bd88]"><ArrowLeft size={17}/> <span className="hidden sm:inline">KARDEN lobby</span></Link>
        <div className="text-center"><p className="text-[9px] tracking-[.35em] text-[#c7a66a]">KARDEN GAMES</p><h1 className="bj-serif text-2xl tracking-[.16em]">BLACKJACK <span className="text-[#c7a66a]">21</span></h1></div>
        <div className="flex items-center gap-2 rounded-full border border-[#c7a66a]/30 bg-black/30 px-3 py-2 text-xs"><CircleDollarSign size={16} className="text-[#d9bb79]"/><span className="font-semibold tabular-nums">{money(wallet)}</span></div>
      </header>
      <div className="mt-3 flex items-center justify-between text-[10px] uppercase tracking-[.18em] text-[#b8aa8e]"><span className="flex items-center gap-1.5"><Users size={13}/> 1–4 players · Dealer bot</span><span className="flex items-center gap-1.5"><ShieldCheck size={13}/> 6-deck shoe</span></div>
      <section className="bj-felt mt-3 flex flex-1 flex-col justify-between rounded-[42px] border-[7px] border-[#51351f] p-3 shadow-2xl sm:rounded-[80px] sm:border-[12px] sm:p-6">
        <div className="flex flex-col items-center pt-2">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#d4b777]/60 bg-[#15130f] text-[#d4b777] shadow-lg"><Bot size={22}/></div>
          <p className="mt-1 text-[10px] font-semibold tracking-[.2em] text-[#e0c991]">DEALER BOT</p>
          <div className="mt-3 flex min-h-[112px] items-center justify-center gap-2">
            {dealer.length ? dealer.map((c,i)=><PlayingCard key={i} card={c}/>) : <div className="flex h-24 items-center gap-2 opacity-60"><div className="bj-empty-card"/><div className="bj-empty-card"/></div>}
          </div>
          <p className="mt-1 text-xs text-[#e7d8b9]">{dealer.length ? (phase==="playing" ? `Showing ${dealerVisible}` : `Dealer total: ${dealerScore}`) : "Waiting for next deal"}</p>
        </div>
        <div className="my-4 flex flex-col items-center">
          <div className="rounded-full border border-[#d5bb7c]/25 bg-black/20 px-4 py-2 text-center"><p className="text-[9px] tracking-[.24em] text-[#d5bb7c]">TABLE STATUS</p><p className="mt-1 text-sm font-medium">{message}</p></div>
          <div className="mt-4 flex items-center gap-4 text-[10px] text-[#d4c7aa]/75"><span>MIN 1,000</span><span className="h-1 w-1 rounded-full bg-[#d5bb7c]"/><span>MAX 50,000</span></div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[0,1,2,3].map((seat)=> <div key={seat} className={`bj-seat ${seat===0?"you":""}`}><div className="flex items-center gap-2"><div className="grid h-8 w-8 place-items-center rounded-full bg-[#c6a96f]/15 text-[#e4ca91]">{seat===0?<Crown size={15}/>:<Users size={14}/>}</div><div className="min-w-0"><p className="truncate text-[11px] font-semibold">{seat===0?"You":`Open seat ${seat+1}`}</p><p className="text-[9px] text-[#c5b99f]/65">{seat===0?"Your hand": "Waiting for player"}</p></div></div>{seat===0 ? <div className="mt-2 flex min-h-[80px] items-center justify-center gap-1">{hand.length?hand.map((c,i)=><PlayingCard key={i} card={c} small/>):<span className="text-[10px] text-[#b9ad93]/45">No cards dealt</span>}</div>:<div className="mt-2 flex h-[80px] items-center justify-center"><span className="text-[9px] tracking-widest text-[#b9ad93]/30">EMPTY SEAT</span></div>}{seat===0&&hand.length>0&&<p className="mt-1 text-center text-[11px] font-bold text-[#e2c17e]">TOTAL {playerTotal}</p>}</div>)}
        </div>
      </section>
      <section className="bj-controls mt-3 rounded-2xl border border-[#c6a96f]/20 bg-[#11130f]/95 p-3 shadow-xl sm:p-4">
        {phase==="betting" ? <><div className="flex items-center justify-between"><div><p className="text-[9px] tracking-[.22em] text-[#c9ae77]">YOUR BET</p><p className="mt-1 text-xl font-semibold tabular-nums">{money(bet)} <span className="text-xs font-normal text-[#a99c81]">chips</span></p></div><div className="flex gap-2"><button className="bj-icon-btn" onClick={()=>setBet(v=>Math.max(1000,v-1000))} aria-label="Decrease bet"><Minus size={16}/></button><button className="bj-icon-btn" onClick={()=>setBet(v=>Math.min(50000,wallet,v+1000))} aria-label="Increase bet"><Plus size={16}/></button></div></div><div className="mt-3 flex flex-wrap gap-2">{betChoices.map(v=><button key={v} onClick={()=>setBet(Math.min(v,wallet))} className={`bj-chip ${bet===v?"selected":""}`}>{v>=1000?`${v/1000}K`:v}</button>)}</div><button disabled={bet>wallet||wallet<1000} onClick={begin} className="bj-primary mt-3 w-full">DEAL CARDS <span>→</span></button></> :
        <><div className="mb-3 flex items-center justify-between"><div><p className="text-[9px] tracking-[.2em] text-[#c9ae77]">ROUND ACTIONS</p><p className="mt-1 text-xs text-[#c7b99e]">{phase==="result"?`Round net: ${roundNet>=0?"+":""}${money(roundNet)} chips`:"Your decision"}</p></div>{phase==="result"&&<button onClick={reset} className="bj-icon-btn" aria-label="New round"><RotateCcw size={16}/></button>}</div>{canPlay?<div className="grid grid-cols-2 gap-2"><button onClick={hit} className="bj-secondary">HIT</button><button onClick={stand} className="bj-primary">STAND</button><button disabled className="bj-secondary opacity-40">SPLIT</button><button disabled className="bj-secondary opacity-40">DOUBLE DOWN</button></div>:<button onClick={reset} className="bj-primary w-full">NEXT ROUND <span>→</span></button>}</>}
        <p className="mt-3 text-center text-[9px] leading-relaxed text-[#8f927f]">Virtual chips only · No real-money value · Blackjack pays 3:2 · Dealer stands on soft 17</p>
      </section>
      <p className="mt-2 text-center text-[9px] tracking-[.12em] text-[#7f806f]">TABLE PREVIEW · MULTIPLAYER LOBBY AND SERVER WALLET CONNECTION TO FOLLOW</p>
    </div>
  </main>;
}
