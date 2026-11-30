"use client";

import {useMemo,useState} from "react";
import Link from "next/link";
import {ArrowLeft,ArrowRight,Shuffle,Spade,Heart,Diamond,Club,Crown,Dices,Check,Users,Coins,Eye,Layers,RotateCcw} from "lucide-react";
import "./teen-patti.css";

type Variation={id:string;name:string;desc:string;detail:string};
const variations:Variation[]=[
 {id:"classic",name:"Classic",desc:"Standard Teen Patti",detail:"Three cards are dealt to every player."},
 {id:"ak47",name:"AK47",desc:"A, K, 4 and 7 are jokers",detail:"Every A, K, 4 and 7 is a joker, across all suits."},
 {id:"1942",name:"1942 Love",desc:"A, 9, 4, 2 + all Hearts",detail:"A, 9, 4 and 2 are jokers in every suit. Every Heart is also a joker."},
 {id:"discard",name:"4 Cards · Discard One",desc:"Deal four, keep three",detail:"Each player receives four cards and discards one before play."},
 {id:"assume",name:"Assume the Third",desc:"Deal two, choose your own third",detail:"Each player chooses the rank and suit of their own assumed third card."},
 {id:"muflis",name:"Muflis",desc:"Lowest-ranked hand wins",detail:"Hand order is reversed: the weakest traditional hand wins."},
 {id:"highest",name:"Highest Card Joker",desc:"Highest rank in your hand is joker",detail:"The highest rank present in each player's hand becomes that player's joker rank."},
 {id:"lowest",name:"Lowest Set Joker",desc:"Lowest rank in your hand is joker",detail:"The lowest rank present in each player's hand becomes that player's joker rank."},
 {id:"display",name:"Display Cards Joker",desc:"Reveal 1–5 random cards as jokers",detail:"The dealer chooses how many random display cards are revealed; their ranks become jokers."},
];
const ranks=["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
const suits=[{id:"S",symbol:"♠",name:"Spades"},{id:"H",symbol:"♥",name:"Hearts"},{id:"D",symbol:"♦",name:"Diamonds"},{id:"C",symbol:"♣",name:"Clubs"}];
const deck = ranks.flatMap(rank=>suits.map(suit=>({rank,suit:suit.id,symbol:suit.symbol,red:suit.id==="H"||suit.id==="D"})));

function PlayingCard({rank,suit}:{rank:string;suit:string}){const s=suits.find(x=>x.id===suit)!;return <div className={`tp-playing-card ${suit==="H"||suit==="D"?"is-red":""}`}><b>{rank}</b><span>{s.symbol}</span></div>}
export default function TeenPattiSetup(){
 const [step,setStep]=useState(1);const [variation,setVariation]=useState("classic");const [assumedRank,setAssumedRank]=useState("7");const [assumedSuit,setAssumedSuit]=useState("H");const [displayCount,setDisplayCount]=useState(5);const [randomCards,setRandomCards]=useState(()=>deck.slice(0,5));
 const chosen=variations.find(v=>v.id===variation)!;
 const drawDisplayCards=()=>{const shuffled=[...deck].sort(()=>Math.random()-.5);setRandomCards(shuffled.slice(0,displayCount));};
 const selectRandom=()=>{const v=variations[Math.floor(Math.random()*variations.length)];setVariation(v.id);};
 const needsConfig=variation==="assume"||variation==="display";
 const readyLabel=variation==="assume"?"Confirm Assumed Card":variation==="display"?"Reveal Display Cards":"Continue";
 const goNext=()=>{if(variation==="display")drawDisplayCards();setStep(2);};
 return <main className="teen-patti-setup min-h-screen text-[#f5eddd]">
  <div className="tp-glow"/>
  <div className="tp-shell">
   <header className="tp-header"><Link href="/" aria-label="Back to lobby" className="tp-back"><ArrowLeft size={19}/></Link><div className="tp-brand"><span>♠</span> KARDEN</div><div className="tp-header-right"><span><Users size={14}/> 2–6 PLAYERS</span><span><Coins size={14}/> 100 BOOT</span></div></header>
   <div className="tp-title"><div className="tp-title-cards"><span>A♠</span><span className="red">K♥</span><span>Q♣</span></div><p>GAME 3</p><h1>TEEN PATTI</h1><small>THE PRIVATE TABLE</small></div>
   <div className="tp-progress"><div className={step>=1?"current":""}><b>1</b><span>VARIATION</span></div><i/><div className={step>=2?"current":""}><b>2</b><span>SETUP</span></div><i/><div className={step>=3?"current":""}><b>3</b><span>CONFIRM</span></div></div>
   {step===1&&<section className="tp-panel tp-variation-panel">
    <div className="tp-section-title"><Dices size={21}/><div><h2>Select Variation</h2><p>Dealer chooses the game for this round</p></div></div>
    <button className="tp-random" onClick={selectRandom}><span className="tp-random-icon"><Shuffle size={26}/></span><span><b>RANDOM VARIATION</b><small>Pick a random game variation</small></span><span className="tp-shuffle-round"><Shuffle size={19}/></span></button>
    <div className="tp-variation-grid">{variations.map((v,i)=><button key={v.id} onClick={()=>setVariation(v.id)} className={`tp-variation ${variation===v.id?"selected":""}`}><span className="tp-variation-mark">{["A♠","AK47","1942","4×","A?","⇵","↑","↓","🂠"][i]}</span><b>{v.name}</b><small>{v.desc}</small>{variation===v.id&&<span className="tp-selected-check"><Check size={13}/></span>}</button>)}</div>
    <div className="tp-selected-note"><span>SELECTED</span><b>{chosen.name}</b><small>{chosen.detail}</small></div>
    <button className="tp-primary" onClick={goNext}>Next <ArrowRight size={18}/></button>
   </section>}
   {step===2&&<section className="tp-panel tp-config-panel">
    <div className="tp-config-heading"><button className="tp-back-inline" onClick={()=>setStep(1)}><ArrowLeft size={16}/> Variations</button><span>ROUND SETUP</span></div>
    <div className="tp-variation-pill"><Crown size={16}/>{chosen.name}</div>
    {variation==="assume"?<div className="tp-assume-config">
      <div className="tp-section-title"><Layers size={21}/><div><h2>Assume the Third</h2><p>Choose your own assumed card</p></div></div>
      <div className="tp-deal-preview"><PlayingCard rank="A" suit="S"/><PlayingCard rank="K" suit="D"/><div className="tp-assumed-placeholder"><span>?</span><small>YOUR 3RD</small></div></div>
      <p className="tp-helper">You receive two cards. Select both the rank and suit of your assumed third card.</p>
      <label className="tp-label">Choose rank</label><div className="tp-rank-scroller">{ranks.map(r=><button key={r} onClick={()=>setAssumedRank(r)} className={assumedRank===r?"active":""}>{r}</button>)}</div>
      <label className="tp-label">Choose suit</label><div className="tp-suit-grid">{suits.map(s=><button key={s.id} onClick={()=>setAssumedSuit(s.id)} className={`${assumedSuit===s.id?"active":""} ${s.id==="H"||s.id==="D"?"red":""}`}><b>{s.symbol}</b><span>{s.name}</span></button>)}</div>
      <div className="tp-assumed-result"><span>YOUR ASSUMED CARD</span><PlayingCard rank={assumedRank} suit={assumedSuit}/><b>{assumedRank}{suits.find(s=>s.id===assumedSuit)?.symbol}</b></div>
      <button className="tp-primary" onClick={()=>setStep(3)}>Confirm Assumed Card <ArrowRight size={18}/></button>
    </div>:variation==="display"?<div className="tp-display-config">
      <div className="tp-section-title"><Eye size={21}/><div><h2>Display Cards Joker</h2><p>Choose how many random cards are revealed</p></div></div>
      <div className="tp-count-row">{[1,2,3,4,5].map(n=><button key={n} onClick={()=>setDisplayCount(n)} className={displayCount===n?"active":""}>{n}</button>)}</div>
      <div className="tp-joker-preview-title">RANDOM DISPLAY CARDS <b>{displayCount}</b></div>
      <div className={`tp-joker-cards count-${displayCount}`}>{randomCards.slice(0,displayCount).map((c,i)=><PlayingCard key={i} rank={c.rank} suit={c.suit}/>)}</div>
      <p className="tp-helper">The cards are selected randomly. All cards matching the displayed ranks become jokers for this round.</p>
      <button className="tp-secondary-button" onClick={drawDisplayCards}><RotateCcw size={16}/> Shuffle display cards</button>
      <button className="tp-primary" onClick={()=>setStep(3)}>Confirm {displayCount} Display Cards <ArrowRight size={18}/></button>
    </div>:<div className="tp-basic-config">
      <div className="tp-section-title"><Check size={21}/><div><h2>{chosen.name}</h2><p>{chosen.detail}</p></div></div>
      {variation==="discard"&&<div className="tp-info-callout">Each player gets 4 cards and discards 1 before the hand begins.</div>}
      <div className="tp-rule-summary"><div><Users/> <span>Players</span><b>2–6</b></div><div><Coins/> <span>Initial boot</span><b>100 chips</b></div><div><Eye/> <span>Initial blind / chaal</span><b>100 / 200</b></div></div>
      <button className="tp-primary" onClick={()=>setStep(3)}>Confirm Variation <ArrowRight size={18}/></button>
    </div>}
   </section>}
   {step===3&&<section className="tp-panel tp-confirm-panel">
    <div className="tp-confirm-icon"><Check size={30}/></div><p className="tp-kicker">ROUND VARIATION CONFIRMED</p><h2>{chosen.name}</h2><p className="tp-confirm-copy">{chosen.detail}</p>
    {variation==="assume"&&<div className="tp-final-card"><span>Your assumed third card</span><PlayingCard rank={assumedRank} suit={assumedSuit}/></div>}
    {variation==="display"&&<div className="tp-joker-cards final-cards">{randomCards.slice(0,displayCount).map((c,i)=><PlayingCard key={i} rank={c.rank} suit={c.suit}/>)}</div>}
    <div className="tp-rule-summary"><div><Users/><span>Seats</span><b>6 fixed seats</b></div><div><Coins/><span>Boot</span><b>100 chips / player</b></div><div><Eye/><span>Blind / Chaal</span><b>100 / 200</b></div></div>
    <p className="tp-demo-note">This is the variation setup UI preview. Multiplayer dealing, betting and round settlement will be connected in the gameplay implementation.</p>
    <button className="tp-primary" onClick={()=>{setStep(1);}}>Done <Check size={18}/></button>
   </section>}
   <footer className="tp-footer">KARDEN · TEEN PATTI · PLAY THE TABLE</footer>
  </div>
 </main>;
}
