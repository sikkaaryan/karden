"use client";

import { GameFriendsInvitePanel } from "@/components/game-friends-invite-panel";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, RotateCcw, Share2, ShieldCheck, Users, Timer, Check } from "lucide-react";
import { ensureGuest, supabase } from "@/lib/supabase";
import { Celebration } from "@/components/celebration";
import { playKardenSound } from "@/lib/audio";
import { useRoomResume } from "@/lib/room-resume";
import { isValidGameRoomCode, normalizeGameRoomCode, shareGameInvite } from "@/lib/game-invites";
import { SharedChat, type SharedChatMessage } from "@/components/shared-chat";
import "./rock-paper-scissors.css";

type Choice = "rock" | "paper" | "scissors";
type Match = {
  id:string; code:string; hostId:string; player1Name:string; player2Id:string|null; player2Name:string|null;
  status:"waiting"|"playing"|"finished"; roundNumber:number; player1Score:number; player2Score:number;
  myChoice:Choice|null; opponentLocked:boolean; opponentChoice:Choice|null;
  player1Choice:Choice|null; player2Choice:Choice|null; roundDeadline:string|null;
  roundWinner:string|null; roundResult:string|null; winnerId:string|null; rematchVotes:string[]; myId:string;
};
const choices:{id:Choice;label:string;symbol:string;beats:Choice;hint:string}[]=[
 {id:"rock",label:"ROCK",symbol:"✊",beats:"scissors",hint:"Crushes scissors"},
 {id:"paper",label:"PAPER",symbol:"✋",beats:"rock",hint:"Covers rock"},
 {id:"scissors",label:"SCISSORS",symbol:"✌️",beats:"paper",hint:"Cuts paper"},
];

export default function RockPaperScissorsPage(){
 const [name,setName]=useState("Player"),[uid,setUid]=useState(""),[joinCode,setJoinCode]=useState("");
 const [match,setMatch]=useState<Match|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [copied,setCopied]=useState(false),[now,setNow]=useState(Date.now());
 const [inviteStatus,setInviteStatus]=useState<"shared"|"copied"|null>(null);
 const [chatMessages,setChatMessages]=useState<SharedChatMessage[]>([]),[chatMessagesScope,setChatMessagesScope]=useState(""),[chatDraft,setChatDraft]=useState(""),[chatDraftScope,setChatDraftScope]=useState(""),[chatError,setChatError]=useState(""),[chatErrorScope,setChatErrorScope]=useState("");
 const matchRef=useRef<Match|null>(null);
 const chatScope=uid&&match?.id?uid+":"+match.id:"";const visibleChatMessages=chatMessagesScope===chatScope?chatMessages:[];const visibleChatDraft=chatDraftScope===chatScope?chatDraft:"";const visibleChatError=chatErrorScope===chatScope?chatError:"";
 useEffect(()=>{matchRef.current=match},[match]);
 useEffect(()=>{const room=new URLSearchParams(window.location.search).get("room");if(room)setJoinCode(normalizeGameRoomCode(room));},[]);
 const refresh=useCallback(async(code:string)=>{
  const {data,error}=await supabase().rpc("karden_game5_snapshot",{p_code:code});
  if(error)throw error;setMatch(data as Match);
 },[]);
 useEffect(()=>{const params=new URLSearchParams(window.location.search);const room=params.get("room");if(params.get("joined")==="1"&&room){void refresh(normalizeGameRoomCode(room)).catch(e=>setError(e instanceof Error?e.message:"Could not open the invited match."));}},[refresh]);
 const resumeRoom=useCallback(()=>{if(match?.code)void refresh(match.code).catch(e=>setError(e.message));},[match?.code,refresh]);
  useRoomResume(resumeRoom,!!match?.code);
  useEffect(()=>{let live=true;void(async()=>{try{const user=await ensureGuest();if(!live)return;setUid(user.id);
  const {data,error}=await supabase().rpc("karden_my_profile");if(error)throw error;
  if(live&&data?.displayName)setName(data.displayName);
 }catch(e){if(live)setError(e instanceof Error?e.message:"Could not connect to KARDEN.");}})();return()=>{live=false}},[]);
 useEffect(()=>{const t=window.setInterval(()=>setNow(Date.now()),200);return()=>window.clearInterval(t)},[]);
 useEffect(()=>{if(!match?.code)return;const code=match.code;const poll=window.setInterval(()=>{void refresh(code).catch(e=>setError(e.message))},1100);return()=>window.clearInterval(poll)},[match?.code,refresh]);
 useEffect(()=>{setChatMessages([]);setChatMessagesScope("");setChatDraft("");setChatDraftScope("");setChatError("");setChatErrorScope("");if(!match?.id||!match.code||!uid)return;let active=true,loading=false;const load=async()=>{if(!active||loading)return;loading=true;try{const {data,error}=await supabase().rpc("karden_game5_chat_list",{p_code:match.code});if(error)throw error;if(active){setChatMessagesScope(chatScope);setChatMessages((data||[]).map((m:{id:string;user_id:string;name:string;message:string;created_at:string;kind?:"text"|"reaction"})=>({id:m.id,userId:m.user_id,name:m.name,body:m.message,createdAt:m.created_at,kind:m.kind})));setChatError("");setChatErrorScope(chatScope);}}catch(e){if(active){setChatErrorScope(chatScope);setChatError(e instanceof Error?e.message:"Chat reconnecting…");}}finally{loading=false;}};void load();const poll=window.setInterval(()=>{if(document.visibilityState==="visible")void load();},3000);const reconnect=()=>{if(document.visibilityState==="visible")void load();};window.addEventListener("online",reconnect);document.addEventListener("visibilitychange",reconnect);return()=>{active=false;window.clearInterval(poll);window.removeEventListener("online",reconnect);document.removeEventListener("visibilitychange",reconnect);};},[chatScope,match?.code]);
 const sendChat=async(message:string,kind:"text"|"reaction"="text")=>{if(!match?.code)throw new Error("Match is not ready");const {error}=await supabase().rpc("karden_game5_chat_send",{p_code:match.code,p_message:message,p_kind:kind});if(error)throw new Error(error.message||"Could not send chat message");};
 const run=async(fn:string,args:Record<string,unknown>)=>{setBusy(true);setError("");try{const {data,error}=await supabase().rpc(fn,args);if(error)throw error;playKardenSound(fn.includes("choice")||fn.includes("move")?"card":"tap");if(data?.code)await refresh(data.code);else if(match?.code)await refresh(match.code);return data}catch(e){setError(e instanceof Error?e.message:"Action could not be completed.");return null}finally{setBusy(false)}};
 const create=async()=>{await run("karden_game5_create",{p_name:name.trim()})};
 const join=async()=>{const code=normalizeGameRoomCode(joinCode);if(!isValidGameRoomCode(code)){setError("Enter a valid 6-character room code.");return;}await run("karden_game5_join",{p_code:code,p_name:name.trim()})};
 const pick=(choice:Choice)=>{if(match&&!match.myChoice&&match.status==="playing")void run("karden_game5_pick",{p_code:match.code,p_choice:choice})};
 const rematch=()=>{if(match)void run("karden_game5_rematch",{p_code:match.code})};
 const copy=async()=>{if(!match)return;try{await navigator.clipboard.writeText(match.code);setCopied(true);window.setTimeout(()=>setCopied(false),1500)}catch{setError("Clipboard unavailable. Share the code manually.")}};
 const shareInvite=async()=>{if(!match)return;try{const result=await shareGameInvite("Rock Paper Scissors","/games/rock-paper-scissors",match.code);setInviteStatus(result);window.setTimeout(()=>setInviteStatus(null),1800)}catch(e){if(e instanceof Error&&e.name!=="AbortError")setError("Could not share invite. Copy the room code instead.")}};
 const isHost=!!match&&match.hostId===uid;
 const myScore=match?(isHost?match.player1Score:match.player2Score):0;
 const theirScore=match?(isHost?match.player2Score:match.player1Score):0;
 const opponent=match?(isHost?match.player2Name:match.player1Name)||"Waiting for player":"";
 const remaining=match?.roundDeadline?Math.max(0,Math.ceil((new Date(match.roundDeadline).getTime()-now)/1000)):15;
 const myRevealed=match?(isHost?match.player1Choice:match.player2Choice):null;
 const theirRevealed=match?(isHost?match.player2Choice:match.player1Choice):null;
 const bothRevealed=!!myRevealed&&!!theirRevealed;
 const myWon=!!match?.roundWinner&&match.roundWinner===uid;
 const voted=!!match?.rematchVotes.includes(uid);
 const choiceLabel=(c:Choice|null)=>choices.find(x=>x.id===c)?.label||"—";
 return <main className="rps-page"><div className="rps-shell">
  <header className="rps-header"><Link href="/" className="rps-back" aria-label="Back to KARDEN"><ArrowLeft size={19}/></Link><Link href="/" className="rps-brand"><span>♠</span>KARDEN</Link><span className="rps-tag">MINI GAME 05</span></header>
  {!match?<section className="rps-lobby">
   <div className="rps-emblem"><span>✊</span><i>VS</i><b>✌️</b></div><p className="rps-eyebrow">TWO PLAYER SHOWDOWN</p><h1>Rock Paper Scissors</h1><p className="rps-sub">Read your rival. Lock your move. Reveal together.</p>
   <div className="rps-panel"><label htmlFor="rps-name">YOUR DISPLAY NAME</label><input id="rps-name" value={name} maxLength={24} onChange={e=>setName(e.target.value)} placeholder="Your name"/>
    <button className="rps-primary" disabled={busy||!name.trim()||name.trim()==="Player"} onClick={()=>void create()}>{busy?"CREATING…":"CREATE A MATCH"} <span>↗</span></button>
    <div className="rps-or"><i/> OR JOIN A FRIEND <i/></div><div className="rps-join"><input aria-label="Room code" value={joinCode} onChange={e=>setJoinCode(normalizeGameRoomCode(e.target.value))} maxLength={18} placeholder="6-CHAR CODE"/><button disabled={busy||joinCode.length!==6||!name.trim()} onClick={()=>void join()}>JOIN</button></div>
    <p className="rps-hint"><ShieldCheck size={13}/> Private room · Exactly two players · No leaderboard</p>
   </div>{error&&<p className="rps-error" role="alert">{error}</p>}
  </section>:<section className="rps-game">
   <div className="rps-game-heading"><div><p className="rps-eyebrow">PRIVATE MATCH</p><h1>Rock Paper Scissors</h1></div><div className="flex items-center gap-2">{match.status==="waiting"&&<><button className="rps-code" onClick={()=>void copy()}><small>ROOM CODE</small><b>{match.code}</b><span><Copy size={11}/>{copied?" COPIED":" COPY"}</span></button><button type="button" className="rps-code" aria-label="Share match invite" onClick={()=>void shareInvite()}><Share2 size={16}/><span>{inviteStatus==="shared"?"SHARED":inviteStatus==="copied"?"LINK COPIED":"SHARE"}</span></button></>}</div></div>
   <div className="rps-scoreboard">
    <div className="rps-player"><span className="rps-avatar">{isHost?"♠":"♦"}</span><b>{isHost?match.player1Name:match.player2Name||"You"}</b><small>YOU</small><strong>{myScore}</strong></div>
    <div className="rps-score-mid"><span>ROUND</span><b>{Math.min(match.roundNumber,5)}<i>/5</i></b><small>FIRST TO 3</small></div>
    <div className="rps-player opponent"><span className="rps-avatar">{isHost?"♦":"♠"}</span><b>{opponent}</b><small>{match.player2Id?"OPPONENT":"WAITING"}</small><strong>{theirScore}</strong></div>
   </div>
   {match.status==="waiting"?<div className="rps-wait"><div className="rps-wait-icon"><Users size={26}/></div><h2>Waiting for your opponent</h2><p>Share your room code. The 15-second rounds begin when your friend joins.</p><button onClick={()=>void shareInvite()}><Share2 size={16}/>{inviteStatus==="shared"?"INVITE SENT":inviteStatus==="copied"?"LINK COPIED":"INVITE A FRIEND"}</button><GameFriendsInvitePanel gameType="rock_paper_scissors" gameName="Rock Paper Scissors" route="/games/rock-paper-scissors" code={match.code} canInvite={match.status==="waiting"&&isHost} variant="rock-paper-scissors" onError={setError}/></div>:match.status==="finished"?<div className="rps-result">
    <div className="rps-trophy">{match.winnerId===uid?"🏆":"✦"}</div><p className="rps-eyebrow">MATCH COMPLETE</p><h2>{match.winnerId===uid?"VICTORY":match.winnerId?"MATCH LOST":"IT'S A DRAW"}</h2><p>{match.winnerId===uid?"You won the best of five.":match.winnerId?opponent+" takes the match.":"Neither player reached three wins."}</p>
    <div className="rps-final-score"><b>{myScore}</b><span>—</span><b>{theirScore}</b></div>
    <button className="rps-primary" disabled={busy||voted} onClick={rematch}><RotateCcw size={16}/>{voted?"WAITING FOR OPPONENT":"REMATCH"}</button><p className="rps-rematch-note">{voted?"Your rematch vote is in.":"Both players must agree to start again."}</p><Link href="/" className="rps-back-home">BACK TO MINI GAMES</Link>
   </div>:<div className="rps-round">
    <div className="rps-round-top"><span>ROUND {match.roundNumber}</span><span className={remaining<=5?"urgent":""}><Timer size={14}/>{remaining}s</span></div>
    {match.roundResult?<div className="rps-reveal">
      <p className="rps-eyebrow">ROUND RESULT</p><h2>{match.roundResult}</h2>
      <div className="rps-reveal-row"><div><span>{choices.find(c=>c.id===myRevealed)?.symbol||"✊"}</span><b>{choiceLabel(myRevealed)}</b><small>YOU</small></div><i>VS</i><div><span>{choices.find(c=>c.id===theirRevealed)?.symbol||"✊"}</span><b>{choiceLabel(theirRevealed)}</b><small>OPPONENT</small></div></div>
      <p className="rps-next">Next round starts automatically</p>
    </div>:<><div className="rps-status"><div className={match.myChoice?"locked":""}><span>{match.myChoice?"✓":"●"}</span><b>{match.myChoice?"YOUR MOVE LOCKED":"MAKE YOUR MOVE"}</b></div><div className={match.opponentLocked?"locked":""}><span>{match.opponentLocked?"✓":"●"}</span><b>{match.opponentLocked?"OPPONENT LOCKED":"OPPONENT CHOOSING"}</b></div></div>
     <div className="rps-choice-title">{match.myChoice?"Your move is locked":"CHOOSE YOUR MOVE"}</div><div className="rps-choices">{choices.map(c=><button key={c.id} className={"rps-choice "+(match.myChoice===c.id?"selected":"")} disabled={busy||!!match.myChoice||remaining<=0} onClick={()=>pick(c.id)}><span>{c.symbol}</span><b>{c.label}</b><small>{c.hint}</small></button>)}</div>
     <p className="rps-secret">Your choice stays hidden until both players lock in.</p>
    </>}
   </div>}
   <div className="mt-4 rounded-2xl border border-[#c9a96e]/30 bg-black/20 p-3"><div className="mb-3"><b className="text-[10px] tracking-[.16em] text-[#e3c98e]">MATCH CHAT</b><p className="mt-1 text-[10px] text-[#9b907c]">Private to both players in this match</p></div><SharedChat key={chatScope} messages={visibleChatMessages} currentUserId={uid} currentUserName={name} draft={visibleChatDraft} onDraftChange={value=>{setChatDraftScope(chatScope);setChatDraft(value)}} onSend={message=>sendChat(message,"text")} onReaction={reaction=>sendChat(reaction,"reaction")} placeholder="Message your opponent…" /><p className="mt-2 text-[10px] text-rose-300" aria-live="polite">{visibleChatError}</p></div>
   {error&&<p className="rps-error" role="alert">{error}</p>}
  </section>}
  <Celebration open={match?.status==="finished"} title={!match?.winnerId?"MATCH DRAW":match.winnerId===uid?"YOU WIN!":"MATCH COMPLETE"} subtitle={match?`${myScore} — ${theirScore} · Best of 5`:""} draw={!match?.winnerId}/>
  <footer className="rps-footer">BEST OF 5 <i>·</i> 15 SECOND TIMER <i>·</i> NO LEADERBOARD</footer>
 </div></main>;
}
