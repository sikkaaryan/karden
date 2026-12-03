"use client";

import { GameFriendsInvitePanel } from "@/components/game-friends-invite-panel";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, RotateCcw, Share2, Sparkles, Users } from "lucide-react";
import { ensureGuest, supabase } from "@/lib/supabase";
import "./tic-tac-toe.css";
import { Celebration } from "@/components/celebration";
import { playKardenSound } from "@/lib/audio";
import { useRoomResume } from "@/lib/room-resume";
import { isValidGameRoomCode, normalizeGameRoomCode, shareGameInvite } from "@/lib/game-invites";
import { SharedChat, type SharedChatMessage } from "@/components/shared-chat";

type Match = {
  id: string; code: string; hostId: string; player1Name: string;
  player2Id: string | null; player2Name: string | null; board: (string | null)[];
  turnMark: "X" | "O"; status: "waiting" | "playing" | "finished";
  winner: "X" | "O" | "draw" | null; rematchVotes: string[]; myId: string;
};

export default function TicTacToePage() {
  const [name, setName] = useState("Player");
  const [uid, setUid] = useState("");
  const [code, setCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [match, setMatch] = useState<Match | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [inviteStatus, setInviteStatus] = useState<"shared" | "copied" | null>(null);
  const channelRef = useRef<ReturnType<ReturnType<typeof supabase>["channel"]> | null>(null);
  const [chatMessages,setChatMessages]=useState<SharedChatMessage[]>([]);const [chatMessagesScope,setChatMessagesScope]=useState("");
  const [chatDraft,setChatDraft]=useState("");const [chatDraftScope,setChatDraftScope]=useState("");
  const [chatError,setChatError]=useState("");const [chatErrorScope,setChatErrorScope]=useState("");
  const chatScope=uid&&match?.id?uid+":"+match.id:"";const visibleChatMessages=chatMessagesScope===chatScope?chatMessages:[];const visibleChatDraft=chatDraftScope===chatScope?chatDraft:"";const visibleChatError=chatErrorScope===chatScope?chatError:"";

  useEffect(() => {
    const room = new URLSearchParams(window.location.search).get("room");
    if (room) setJoinCode(normalizeGameRoomCode(room));
  }, []);

  const refresh = useCallback(async (roomCode: string) => {
    const { data, error } = await supabase().rpc("karden_game3_snapshot", { p_code: roomCode });
    if (error) throw error;
    setMatch(data as Match);
  }, []);
  const resumeRoom = useCallback(() => {
    if (match?.code) void refresh(match.code).catch(e => setError(e.message));
  }, [match?.code, refresh]);
  useEffect(()=>{const params=new URLSearchParams(window.location.search);const room=params.get("room");if(params.get("joined")==="1"&&room){void refresh(normalizeGameRoomCode(room)).catch(e=>setError(e instanceof Error?e.message:"Could not open the invited Tic Tac Toe match."));}},[refresh]);
  useRoomResume(resumeRoom, !!match?.code);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const user = await ensureGuest();
        if (!live) return;
        setUid(user.id);
        const { data, error } = await supabase().rpc("karden_my_profile");
        if (error) throw error;
        if (live && data?.displayName) setName(data.displayName);
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : "Could not connect to KARDEN.");
      }
    })();
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!match?.id) return;
    const db = supabase();
    const channel = db.channel("game3:" + match.id)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "karden_game3_rooms", filter: "id=eq." + match.id }, () => {
        void refresh(match.code).catch(e => setError(e.message));
      })
      .subscribe();
    channelRef.current = channel;
    const poll = window.setInterval(() => { void refresh(match.code).catch(() => {}); }, 2500);
    return () => {
      window.clearInterval(poll);
      void db.removeChannel(channel);
      channelRef.current = null;
    };
  }, [match?.id, match?.code, refresh]);

  useEffect(()=>{setChatMessages([]);setChatMessagesScope("");setChatDraft("");setChatDraftScope("");setChatError("");setChatErrorScope("");if(!match?.id||!match.code||!uid)return;let active=true,loading=false;const load=async()=>{if(!active||loading)return;loading=true;try{const {data,error}=await supabase().rpc("karden_game3_chat_list",{p_code:match.code});if(error)throw error;if(active){setChatMessagesScope(chatScope);setChatMessages((data||[]).map((m:{id:string;user_id:string;name:string;message:string;created_at:string;kind?:"text"|"reaction"})=>({id:m.id,userId:m.user_id,name:m.name,body:m.message,createdAt:m.created_at,kind:m.kind})));setChatError("");setChatErrorScope(chatScope);}}catch(e){if(active){setChatErrorScope(chatScope);setChatError(e instanceof Error?e.message:"Chat reconnecting…");}}finally{loading=false;}};void load();const poll=window.setInterval(()=>{if(document.visibilityState==="visible")void load();},3000);const reconnect=()=>{if(document.visibilityState==="visible")void load();};window.addEventListener("online",reconnect);document.addEventListener("visibilitychange",reconnect);return()=>{active=false;window.clearInterval(poll);window.removeEventListener("online",reconnect);document.removeEventListener("visibilitychange",reconnect);};},[chatScope,match?.code]);
  const sendChat=async(message:string,kind:"text"|"reaction"="text")=>{if(!match?.code)throw new Error("Match is not ready");const {error}=await supabase().rpc("karden_game3_chat_send",{p_code:match.code,p_message:message,p_kind:kind});if(error)throw new Error(error.message||"Could not send chat message");};

  const run = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true); setError("");
    try {
      const { data, error } = await supabase().rpc(fn, args);
      if (error) throw error;
      playKardenSound(fn.includes("move") || fn.includes("play") ? "card" : "tap");
      if (data?.code) {
        setCode(data.code);
        await refresh(data.code);
      } else if (code) await refresh(code);
      return data;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action could not be completed.");
      return null;
    } finally { setBusy(false); }
  };

  const create = async () => {
    const result = await run("karden_game3_create", { p_name: name.trim() });
    if (result?.code) setCode(result.code);
  };
  const join = async () => {
    const code = normalizeGameRoomCode(joinCode);
    if (!isValidGameRoomCode(code)) { setError("Enter a valid 6-character room code."); return; }
    const result = await run("karden_game3_join", { p_code: code, p_name: name.trim() });
    if (result?.code) setCode(result.code);
  };
  const move = (cell: number) => {
    if (!match || busy || match.status !== "playing") return;
    void run("karden_game3_move", { p_code: match.code, p_cell: cell });
  };
  const rematch = () => { if (match) void run("karden_game3_rematch", { p_code: match.code }); };
  const copyCode = async () => {
    if (!match) return;
    try { await navigator.clipboard.writeText(match.code); setCopied(true); window.setTimeout(() => setCopied(false), 1600); }
    catch { setError("Clipboard access is unavailable. Share the code manually."); }
  };

  const shareInvite = async () => {
    if (!match) return;
    try {
      const result = await shareGameInvite("Tic Tac Toe", "/games/tic-tac-toe", match.code);
      setInviteStatus(result);
      window.setTimeout(() => setInviteStatus(null), 1800);
    } catch (e) {
      if (e instanceof Error && e.name !== "AbortError") setError("Could not share invite. Copy the room code instead.");
    }
  };

  const isX = !!match && match.hostId === uid;
  const myMark = isX ? "X" : "O";
  const opponentName = match?.player2Name || "Waiting for player";
  const myTurn = !!match && match.status === "playing" && match.turnMark === myMark;
  const winnerName = match?.winner === "draw" ? "It's a draw" : match?.winner === "X" ? match.player1Name : match?.winner === "O" ? (match.player2Name || "Player 2") : "";
  const voted = !!match?.rematchVotes.includes(uid);

  return (
    <main className="ttt-page">
      <div className="ttt-glow" />
      <Celebration open={match?.status === "finished"} title={winnerName} subtitle={match?.winner === "draw" ? "A perfectly matched round." : "The board belongs to you."} draw={match?.winner === "draw"} />
      <div className="ttt-shell">
        <header className="ttt-header">
          <Link href="/" className="ttt-back" aria-label="Back to KARDEN"><ArrowLeft size={19}/></Link>
          <Link href="/" className="ttt-brand"><span>♠</span><b>KARDEN</b></Link>
          <span className="ttt-game-no">MINI GAME 03</span>
        </header>

        {!match ? (
          <section className="ttt-lobby">
            <div className="ttt-mark-art" aria-hidden="true"><span>X</span><i/><b>O</b></div>
            <p className="ttt-eyebrow">TWO PLAYER CLASSIC</p>
            <h1>Tic Tac Toe</h1>
            <p className="ttt-subtitle">One grid. Two minds. Make your move.</p>
            <div className="ttt-panel">
              <label htmlFor="ttt-name">YOUR DISPLAY NAME</label>
              <input id="ttt-name" value={name} maxLength={24} onChange={e => setName(e.target.value)} placeholder="Your name"/>
              <button className="ttt-primary" disabled={busy || !name.trim() || name.trim() === "Player"} onClick={() => void create()}>
                {busy ? "CREATING…" : "CREATE A MATCH"} <span>↗</span>
              </button>
              <div className="ttt-or"><i/> OR JOIN A FRIEND <i/></div>
              <div className="ttt-join-row">
                <input aria-label="Match code" value={joinCode} onChange={e => setJoinCode(normalizeGameRoomCode(e.target.value))} placeholder="6-CHAR CODE" maxLength={18}/>
                <button disabled={busy || joinCode.length !== 6 || !name.trim() || name.trim() === "Player"} onClick={() => void join()}>JOIN</button>
              </div>
              <p className="ttt-hint">Create a match and share its code with one friend.</p>
            </div>
            {error && <p className="ttt-error" role="alert">{error}</p>}
          </section>
        ) : (
          <section className="ttt-match">
            <div className="ttt-match-top">
              <div><p className="ttt-eyebrow">PRIVATE MATCH</p><h1>Tic Tac Toe</h1></div>
              <div className="flex items-center gap-2">{match.status==="waiting"&&<><button className="ttt-code" onClick={() => void copyCode()}><span>ROOM CODE</span><b>{match.code}</b><small><Copy size={12}/>{copied ? " COPIED" : " COPY"}</small></button><button type="button" className="ttt-code" aria-label="Share match invite" onClick={() => void shareInvite()}><Share2 size={17}/><small>{inviteStatus==="shared"?"SHARED":inviteStatus==="copied"?"LINK COPIED":"SHARE"}</small></button></>}</div>
            </div>
            <div className="ttt-players">
              <div className={"ttt-player " + (match.turnMark === "X" && match.status === "playing" ? "active" : "")}>
                <div className="ttt-player-symbol x">X</div><div><b>{match.player1Name}</b><small>{isX ? "YOU · PLAYER 1" : "PLAYER 1"}</small></div><strong>X</strong>
              </div>
              <div className="ttt-vs">VS</div>
              <div className={"ttt-player " + (match.turnMark === "O" && match.status === "playing" ? "active" : "")}>
                <div className="ttt-player-symbol o">O</div><div><b>{opponentName}</b><small>{!isX ? "YOU · PLAYER 2" : "PLAYER 2"}</small></div><strong>O</strong>
              </div>
            </div>
            {match.status === "waiting" ? (
              <div className="ttt-waiting"><div className="ttt-wait-pulse"><Users size={25}/></div><h2>Waiting for your opponent</h2><p>Share the room code. Your match begins as soon as they join.</p><button onClick={() => void shareInvite()}><Share2 size={16}/> {inviteStatus === "shared" ? "INVITE SENT" : inviteStatus === "copied" ? "LINK COPIED" : "INVITE A FRIEND"}</button><GameFriendsInvitePanel gameType="tic_tac_toe" gameName="Tic Tac Toe" route="/games/tic-tac-toe" code={match.code} canInvite={match.status==="waiting"&&isX} variant="tic-tac-toe" onError={setError}/></div>
            ) : (
              <>
                <div className={"ttt-turn-banner " + (match.status === "finished" ? "finished" : myTurn ? "your-turn" : "")}>
                  {match.status === "finished" ? <><Sparkles size={17}/><b>{winnerName === "It's a draw" ? winnerName : winnerName + " wins!"}</b></> : <><span className="ttt-turn-dot"/><b>{myTurn ? "YOUR TURN" : (match.turnMark === "X" ? match.player1Name : match.player2Name) + "'S TURN"}</b><small>{myTurn ? "Make your move" : "Waiting for opponent"}</small></>}
                </div>
                <div className="ttt-board" role="group" aria-label="Tic Tac Toe board">
                  {match.board.map((mark, index) => <button key={index} className={"ttt-cell " + (mark === "X" ? "mark-x" : mark === "O" ? "mark-o" : "")} aria-label={"Square " + (index + 1) + (mark ? ", " + mark : ", empty")} disabled={!myTurn || !!mark || busy || match.status !== "playing"} onClick={() => move(index)}>{mark && <span>{mark}</span>}</button>)}
                </div>
                {match.status === "finished" ? (
                  <div className="ttt-rematch">
                    <button className="ttt-primary" onClick={rematch} disabled={busy || voted}><RotateCcw size={17}/>{voted ? "WAITING FOR OPPONENT" : "PLAY AGAIN"}</button>
                    <p>{voted ? "Your rematch vote is in. The board resets when both players agree." : "Both players must choose Play Again to start a fresh round."}</p>
                    <button className="ttt-leave" onClick={() => { setMatch(null); setCode(""); setError(""); }}>BACK TO MINI GAMES</button>
                  </div>
                ) : (
                  <p className="ttt-board-hint">First to connect three marks wins. A full grid is a draw.</p>
                )}
              </>
            )}
            <div className="mt-4 rounded-2xl border border-[#c9a96e]/30 bg-black/20 p-3"><div className="mb-3"><b className="text-[10px] tracking-[.16em] text-[#e3c98e]">MATCH CHAT</b><p className="mt-1 text-[10px] text-[#9b907c]">Private to both players in this match</p></div><SharedChat key={chatScope} messages={visibleChatMessages} currentUserId={uid} currentUserName={name} draft={visibleChatDraft} onDraftChange={value=>{setChatDraftScope(chatScope);setChatDraft(value)}} onSend={message=>sendChat(message,"text")} onReaction={reaction=>sendChat(reaction,"reaction")} placeholder="Message your opponent…" /><p className="mt-2 text-[10px] text-rose-300" aria-live="polite">{visibleChatError}</p></div>
            {error && <p className="ttt-error" role="alert">{error}</p>}
          </section>
        )}
        <footer className="ttt-footer">CLASSIC RULES <span>·</span> TWO PLAYERS <span>·</span> NO LIMITS, JUST LOGIC</footer>
      </div>
    </main>
  );
}
