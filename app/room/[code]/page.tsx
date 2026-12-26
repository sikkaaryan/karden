"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CharacterAvatar } from "@/components/character-avatar";
import { ArrowLeft, Copy, Crown, Shield, Users, Clock, MessageCircle, Share2, LogOut } from "lucide-react";
import { ensureGuest, supabase } from "@/lib/supabase";
import type { Card, RoomSnapshot } from "@/lib/types";
import { playKardenSound } from "@/lib/audio";
import { useRoomResume } from "@/lib/room-resume";
import { SharedChat } from "@/components/shared-chat";
import { Celebration } from "@/components/celebration";

const suitGlyph = { S: "♠", H: "♥", D: "♦", C: "♣" };
function playCardSound() { playKardenSound("card"); }
function PlayingCard({ card, selected, onClick, disabled = false }: { card: Card; selected?: boolean; onClick?: () => void; disabled?: boolean }) {
  const red = card.suit === "H" || card.suit === "D";
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const choose = () => {
    playCardSound();
    onClick?.();
  };
  const clearPress = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };
  return (
    <button
      disabled={disabled}
      onPointerDown={() => {
        longPressed.current = false;
        clearPress();
        pressTimer.current = setTimeout(() => {
          longPressed.current = true;
          choose();
        }, 420);
      }}
      onPointerUp={clearPress}
      onPointerLeave={clearPress}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (longPressed.current) {
          longPressed.current = false;
          return;
        }
        choose();
      }}
      className={`playing-card relative w-[54px] h-[82px] sm:w-[62px] sm:h-[92px] shrink-0 p-1.5 flex flex-col justify-between text-left transition-all ${red ? "red" : ""} ${selected ? "selected-card -translate-y-3 ring-2 ring-[#c9a96e]" : ""} disabled:opacity-60`}
    >
      <span className="text-sm font-bold leading-none">{card.rank}</span>
      <span className="text-2xl self-center">{suitGlyph[card.suit]}</span>
      <span className="text-xs self-end rotate-180">{card.rank}</span>
    </button>
  );
}
function AvatarFace({ avatar, name }: { avatar: string; name: string }) {
  return <CharacterAvatar avatar={avatar} name={name} size={40} className="rounded-full" />;
}
export default function Room() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const code = params.code.toUpperCase();
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [handSort, setHandSort] = useState<"rank" | "suit">("rank");
  const [now, setNow] = useState(Date.now());
  const [showScores, setShowScores] = useState(false);
  const [showHostTools, setShowHostTools] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [copied, setCopied] = useState(false);
  const [friends, setFriends] = useState<Array<{userId:string;name:string;avatar:string}>>([]);
  const [sentInvites, setSentInvites] = useState<string[]>([]);
  const [showFriends, setShowFriends] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [chatText, setChatText] = useState("");
  const expiredDeadline = useRef<string | null>(null);
  const finalizedRematch = useRef<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      await ensureGuest();
      const db = supabase();
      const { error: heartbeatError } = await db.rpc("karden_heartbeat", {
        p_code: code,
      });
      if (heartbeatError) throw heartbeatError;
      const { data: initialData, error } = await db.rpc("karden_room_snapshot", { p_code: code });
      if (error) throw error;
      let data = initialData;
      if (data.status === "playing" && data.turnDeadline && Date.parse(data.turnDeadline) <= Date.now()) {
        await db.rpc("karden_expire_turn", { p_code: code });
        const refreshed = await db.rpc("karden_room_snapshot", {
          p_code: code,
        });
        if (refreshed.error) throw refreshed.error;
        data = refreshed.data;
      }
      setRoom(data as RoomSnapshot);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load room");
    } finally {
      setLoading(false);
    }
  }, [code]);
  const resumeRoom = useCallback(() => { void refresh(); }, [refresh]);
  useRoomResume(resumeRoom, !!room?.roomId);
  useEffect(() => {
    void refresh();
    const poll = setInterval(() => void refresh(), room?.status === "finished" ? 1200 : 15000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh, room?.status]);
  useEffect(() => {
    if (!room?.roomId) return;
    let cancelled = false;
    let channel: ReturnType<ReturnType<typeof supabase>["channel"]> | null = null;
    const db = supabase();
    void (async () => {
      await db.realtime.setAuth();
      if (cancelled) return;
      channel = db
        .channel(`room:${room.roomId}`, { config: { private: true } })
        .on("broadcast", { event: "state_changed" }, () => void refresh())
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (channel) void db.removeChannel(channel);
    };
  }, [room?.roomId, refresh]);
  const me = room ? room.players.find((p) => p.id === room.me.id) : undefined;
  const isTurn = !!room && room.status === "playing" && room.currentPlayerId === room.me.id;
  const seconds = room?.turnDeadline ? Math.max(0, Math.ceil((new Date(room.turnDeadline).getTime() - now) / 1000)) : 0;
  useEffect(() => {
    if (room?.status !== "playing" || !room.turnDeadline || seconds > 0 || expiredDeadline.current === room.turnDeadline) return;
    expiredDeadline.current = room.turnDeadline;
    void refresh();
  }, [room?.status, room?.turnDeadline, seconds, refresh]);
  useEffect(() => {
    const rematch = room?.rematch;
    if (!rematch?.newRoomCode || !rematch.included || rematch.newRoomCode === code) return;
    router.replace(`/room/${rematch.newRoomCode}`);
  }, [room?.rematch, code, router]);
  useEffect(() => {
    const rematch = room?.rematch;
    if (!room || !me?.isHost || !rematch?.allReady || rematch.newRoomCode) return;
    const key = `${code}:all-ready`;
    if (finalizedRematch.current === key) return;
    finalizedRematch.current = key;
    void (async () => {
      try {
        const { data, error } = await supabase().rpc("karden_rematch_start_all", { p_code: code });
        if (error) throw error;
        if (typeof data?.newRoomCode === "string") {
          window.location.assign("/room/" + data.newRoomCode);
          return;
        }
        await refresh();
      } catch (e) {
        finalizedRematch.current = null;
        setError(e instanceof Error ? e.message : "Could not start the unanimous rematch.");
      }
    })();
  }, [room, me, code, refresh]);
  useEffect(() => {
    const rematch = room?.rematch;
    if (!room || !me?.isHost || !rematch?.deadline || rematch.allReady || rematch.newRoomCode || Date.parse(rematch.deadline) > now) return;
    if (finalizedRematch.current === code) return;
    finalizedRematch.current = code;
    void (async () => {
      try {
        const { data, error } = await supabase().rpc("karden_rematch_finalize", { p_code: code });
        if (error) throw error;
        if (typeof data?.newRoomCode === "string") {
          window.location.assign("/room/" + data.newRoomCode);
          return;
        }
        await refresh();
      } catch (e) {
        finalizedRematch.current = null;
        setError(e instanceof Error ? e.message : "Could not continue with the host-only rematch.");
      }
    })();
  }, [room, me, now, code, refresh]);
  useEffect(() => { if (!room || room.status === "finished") return; let active = true; void supabase().rpc("karden_friend_list").then(({data,error}) => { if (active && !error) setFriends((data?.friends ?? []) as Array<{userId:string;name:string;avatar:string}>); }); return () => { active = false; }; }, [room?.roomId, room?.status]);
  async function inviteKardenFriend(friendId:string) { setBusy(true); setError(""); try { const {error} = await supabase().rpc("karden_send_room_invite",{p_code:code,p_friend_id:friendId}); if (error) throw error; setSentInvites(current => current.includes(friendId) ? current : [...current,friendId]); } catch(e) { setError(e instanceof Error ? e.message : "Could not invite this friend."); } finally { setBusy(false); } }
  const selectedCards = useMemo(() => room?.me.hand.filter((c) => selected.includes(c.id)) ?? [], [room, selected]);
  const canCall = !!room && isTurn && room.phase === "playing" && !room.pendingPick && room.handTotal < room.config.callThreshold;
  const sameRank = selectedCards.length === 0 || selectedCards.every((c) => c.rank === selectedCards[0].rank);
  const sortedHand = useMemo(() => {
    const ranks: Record<string, number> = { A: 1, J: 11, Q: 12, K: 13 };
    const suits: Record<string, number> = { S: 0, H: 1, D: 2, C: 3 };
    return [...(room?.me.hand ?? [])].sort((a, b) => {
      const ar = ranks[a.rank] ?? Number(a.rank),
        br = ranks[b.rank] ?? Number(b.rank);
      return handSort === "rank" ? ar - br || suits[a.suit] - suits[b.suit] : suits[a.suit] - suits[b.suit] || ar - br;
    });
  }, [room?.me.hand, handSort]);
  async function action(fn: string, args: Record<string, unknown> = {}) {
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase().rpc(fn, { p_code: code, ...args });
      if (error) throw error;
      playKardenSound("tap");
      setSelected([]);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }
  async function leaveRoom() {
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase().rpc("karden_leave_room", { p_code: code });
      if (error) throw error;
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not leave this room.");
      setShowLeaveConfirm(false);
    } finally {
      setBusy(false);
    }
  }
  async function voteRematch() {
    if (!room || room.rematch?.hasVoted) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase().rpc("karden_rematch_vote", { p_code: code });
      if (error) throw error;
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not register your rematch vote.");
    } finally {
      setBusy(false);
    }
  }
  const rematchPanel = room?.rematch ? (
    <div className="mt-5 rounded-2xl border border-[#c9a96e]/30 bg-[#c9a96e]/[.06] p-4 text-left">
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow">Next game</p>
        <span className="gold text-xs tabular-nums">{room.rematch.votesCount ?? 0}/{room.rematch.totalPlayers ?? room.players.length} ready</span>
      </div>
      {room.rematch.newRoomCode ? (
        <p className="text-sm mt-2">{room.rematch.included ? "Opening the new table…" : "The host continued alone. You can stay here or start another table."}</p>
      ) : (
        <>
          <p className="text-sm mt-2">{room.rematch.allReady || (room.rematch.totalPlayers > 0 && room.rematch.votesCount === room.rematch.totalPlayers) ? "Everyone is ready. Starting the next game…" : room.rematch.waitingNames?.length ? `Waiting for ${room.rematch.waitingNames.join(", ")}` : "Waiting for the remaining players to respond…"}</p>
          <p className="muted text-xs mt-2">The table waits 30 seconds from the first rematch vote. If anyone is still missing, the host continues alone with the same settings.</p>
          {room.rematch.deadline && <p className="gold text-xs mt-2 tabular-nums">{Math.max(0,Math.ceil((Date.parse(room.rematch.deadline)-now)/1000))} seconds remaining</p>}
        </>
      )}
    </div>
  ) : null;
  async function copyRoomCode() {
    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        await navigator.clipboard.writeText(code);
      } else {
        const field = document.createElement("textarea");
        field.value = code;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const didCopy = document.execCommand("copy");
        field.remove();
        if (!didCopy) throw new Error("Clipboard access is unavailable. Room code: " + code);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not copy room code: " + code);
    }
  }
  async function inviteFriend() {
    const inviteUrl = window.location.origin + "/room/" + code;
    const message = "Join my KARDEN table! Room code: " + code;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Join my KARDEN room", text: message, url: inviteUrl });
      } else {
        await copy();
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      setError(e instanceof Error ? e.message : "Could not open the share menu.");
    }
  }
  async function copy() {
    const invite = `${window.location.origin}/room/${code}`;
    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        await navigator.clipboard.writeText(invite);
      } else {
        const field = document.createElement("textarea");
        field.value = invite;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        if (!copied) throw new Error("Clipboard access is unavailable. Copy this link manually: " + invite);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch (e) {
      setError(e instanceof Error ? e.message : `Could not copy the invite link: ${invite}`);
    }
  }
  async function sendChat(body: string, kind: "text" | "reaction"): Promise<void> {
    if (!body.trim()) throw new Error("Message cannot be empty");
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase().rpc("karden_send_message", {
        p_code: code,
        p_body: body,
        p_kind: kind,
      });
      if (error) throw error;
      try {
        await refresh();
      } catch {
        setError("Message sent. Chat refresh is delayed and will update automatically.");
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not send message";
      throw new Error(message);
    } finally {
      setBusy(false);
    }
  }
  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }
  if (loading) return <main className="min-h-screen grid place-items-center muted text-sm">Opening your private table…</main>;
  return (
    <main className="karden-room min-h-screen px-3 py-4 flex justify-center safe-area">
      <Celebration open={room?.status === "finished"} title={room?.lastAction === "The host ended the room" ? "Table closed" : room?.roundResult?.tie ? "It’s a tie" : room?.players.find((p) => !p.eliminated)?.name ?? "The Champion"} subtitle={room?.lastAction === "The host ended the room" ? "This table has been closed." : "KARDEN · Match complete"} draw={!!room?.roundResult?.tie || room?.lastAction === "The host ended the room"} />
      <div className="w-full max-w-md">
        <header className="flex justify-between items-center mb-6">
          <button className="secondary !p-2" onClick={() => router.push("/")}>
            <ArrowLeft size={18} />
          </button>
          <span className="karden-brand serif">
            <span className="brand-spade">♠</span>KARDEN
          </span>
          <div className="flex gap-2">
            {room?.status !== "finished" && <button type="button" className="secondary !p-2 text-xs text-red-300" onClick={() => setShowLeaveConfirm(true)} aria-label="Leave room"><LogOut size={16} /></button>}
            <button aria-label={showChat ? "Close table chat" : "Open table chat"} className="secondary !p-2 text-xs gold" onClick={() => setShowChat((v) => !v)}>
              <MessageCircle size={16} />
            </button>
            {room?.status === "lobby" && <button className="secondary !p-2 text-xs gold" onClick={() => void inviteFriend()} aria-label="Share room"><Share2 size={15}/></button>}
            {room?.status === "lobby" && <button className="secondary !p-2 text-xs gold" onClick={() => void copy()} aria-label="Copy room link">
              {copied ? <span className="text-[11px]">Copied!</span> : <Copy size={15} />}
            </button>}
          </div>
        </header>
        {showLeaveConfirm && <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/75 p-4" role="presentation" onClick={() => !busy && setShowLeaveConfirm(false)}><section role="dialog" aria-modal="true" aria-labelledby="leave-room-title" className="panel w-full max-w-sm rounded-2xl border border-[#c9a96e]/50 p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}><p className="karden-brand serif text-center text-lg gold"><span className="brand-spade">♠</span>KARDEN</p><h2 id="leave-room-title" className="serif text-2xl text-center mt-3">Leave this table?</h2><p className="muted text-sm text-center mt-2">Your seat, cards and score will be saved. You can rejoin this room later while it remains active.</p><div className="grid grid-cols-2 gap-2 mt-5"><button type="button" disabled={busy} onClick={() => setShowLeaveConfirm(false)} className="secondary text-sm">Stay in Room</button><button type="button" disabled={busy} onClick={() => void leaveRoom()} className="primary text-sm !bg-red-950 !text-red-100">{busy ? "Leaving…" : "Yes, Leave Room"}</button></div></section></div>}
        {error && <div className="mb-4 rounded-xl border border-red-900/60 bg-red-950/30 p-3 text-sm text-red-200">{error}</div>}
        {!room ? (
          <div className="panel p-6 text-sm muted">
            Room unavailable.{" "}
            <button onClick={() => void refresh()} className="gold underline">
              Retry
            </button>
          </div>
        ) : (
          <>
            <div className="text-center mb-5">
              <p className="eyebrow mb-1">{room.status === "lobby" ? "Private room" : `Round ${room.round}`}</p>
              <h1 className="serif text-3xl gold tracking-[.18em]">{room.code}</h1>
            </div>
            {room.status === "lobby" ? (
              <>
                <section className="panel p-5 mb-4">
                  <div className="flex justify-between items-center mb-4">
                    <div>
                      <p className="text-xs muted uppercase tracking-widest">Players at the table</p>
                      <p className="serif text-2xl mt-1">
                        {room.players.length}
                        <span className="muted text-base"> / {room.config.maxPlayers}</span>
                      </p>
                    </div>
                    <Users className="gold" size={22} />            </div>
                  <div className="space-y-3">
                    {room.players.map((p) => (
                      <div key={p.id} className="flex items-center gap-3 p-3 rounded-xl bg-white/[.035]">
                        <div className="w-10 h-10 rounded-full border border-[var(--line)] bg-[#1c3025] flex items-center justify-center overflow-hidden">
                          <AvatarFace avatar={p.avatar} name={p.name} />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm">{p.name}</p>
                          <p className="text-[10px] muted uppercase tracking-wider">
                            {p.isHost ? "Host" : "Player"} · Seat {p.seat}
                          </p>
                        </div>
                        {p.isHost && <Crown size={16} className="gold" />}
                        {me?.isHost && p.id !== room.me.id && (
                          <button
                            onClick={() =>
                              void action("karden_kick_player", {
                                p_player_id: p.id,
                              })
                            }
                            className="text-[10px] text-red-300 border border-red-900/50 rounded-lg px-2 py-1"
                          >
                            Kick
                          </button>
                        )}
                        <span title={p.connected ? "Connected" : "Disconnected"} className={`w-2 h-2 rounded-full ${p.connected ? "bg-emerald-400" : "bg-red-400"}`} />
                      </div>
                    ))}
                  </div>
                  <p className="muted text-xs mt-4 text-center">Waiting for the host to start the game</p>
                </section>
                {me?.isHost && room.players.length < room.config.maxPlayers && <>
                <section className="panel p-4 mb-4">
                  <div className="flex items-center justify-between gap-3">
                    <div><p className="eyebrow">Your KARDEN friends</p><p className="muted text-xs mt-1">Invite an accepted friend straight to this table.</p></div>
                    <button type="button" className="secondary text-xs" onClick={() => setShowFriends(v => !v)}>{showFriends ? "Hide" : "Invite friends"}</button>
                  </div>
                  {showFriends && <div className="mt-3 space-y-2">
                    {friends.length ? friends.map(friend => <div key={friend.userId} className="flex items-center gap-3 rounded-xl bg-white/[.035] p-2">
                      <div className="w-9 h-9 rounded-full bg-[#1c3025] flex items-center justify-center overflow-hidden"><AvatarFace avatar={friend.avatar} name={friend.name}/></div>
                      <span className="text-sm flex-1">{friend.name}</span>
                      <button type="button" disabled={busy || sentInvites.includes(friend.userId)} onClick={() => void inviteKardenFriend(friend.userId)} className="secondary text-xs disabled:opacity-50">{sentInvites.includes(friend.userId) ? "Invited" : "Invite"}</button>
                    </div>) : <p className="muted text-xs py-2">No accepted friends yet. Add friends from Friends &amp; account on the home screen.</p>}
                  </div>}
                </section>
                <section className="panel p-4 mb-4">
                  <p className="eyebrow mb-2">Bring your people to the table</p>
                  <p className="muted text-xs mb-3">Share the room link or send the 6-character code to a friend.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => void inviteFriend()} className="primary flex items-center justify-center gap-2 text-xs">
                      <Share2 size={15} /> Invite a friend
                    </button>
                    <button type="button" onClick={() => void copyRoomCode()} className="secondary flex items-center justify-center gap-2 text-xs">
                      <Copy size={15} /> {copied ? "Copied!" : "Copy room code"}
                    </button>
                  </div>
                </section>
                </> }
                <section className="panel p-5 mb-4">
                  <div className="flex items-center gap-2 mb-4">
                    <Shield size={16} className="gold" />
                    <h2 className="text-sm">Table rules</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-y-4 text-xs">
                    {[
                      ["Cards per player", room.config.initialCards],
                      ["Decks", room.config.decks],
                      ["Call below", room.config.callThreshold],
                      ["Burst penalty", `+${room.config.burstPenalty}`],
                      ["Elimination score", room.config.maxScore],
                      ["Turn timer", `${room.config.turnSeconds}s`],
                      ["Joker rank", room.config.jokerRank],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <p className="muted">{k}</p>
                        <p className="mt-1">{v}</p>
                      </div>
                    ))}
                  </div>
                </section>
                {me?.isHost && (
                  <button disabled={busy || room.players.length < 2} onClick={() => void action("karden_start_game")} className="primary w-full disabled:opacity-40">
                    {busy ? "Starting…" : "Start game"}
                  </button>
                )}
              </>
            ) : (
              <>
                {room.status === "finished" && room.phase !== "round_result" ? (
                  <section className="panel p-6 text-center mb-4">
                    <div className="overall-outro-hero">
                      <div className="outro-trophy">♛</div>
                      <p className="eyebrow mb-2">{room.lastAction === "The host ended the room" ? "The table has closed" : "The final hand has been played"}</p>
                      <h2 className="serif text-4xl gold">{room.lastAction === "The host ended the room" ? "Table closed" : room.roundResult?.tie ? "It's a tie" : "The Champion"}</h2>
                      <p className="muted text-sm mt-2">{room.lastAction}</p>
                      {room.lastAction !== "The host ended the room" && !room.roundResult?.tie && room.players.find((p) => !p.eliminated) && <p className="overall-winner-name">{room.players.find((p) => !p.eliminated)?.name}</p>}
                      {room.lastAction !== "The host ended the room" && (room.roundResult?.tie ? <p className="muted text-xs mt-2">KARDEN · A shared finish</p> : <p className="muted text-xs mt-2">KARDEN · Overall winner</p>)}
                    </div>
                    <div className="mt-5 space-y-2">
                      {room.players
                        .slice()
                        .sort((a, b) => a.score - b.score)
                        .map((p) => (
                          <div key={p.id} className="flex justify-between text-sm">
                            <span>{p.name}</span>
                            <b className="gold">{p.score}</b>
                          </div>
                        ))}
                    </div>
                    {!room.rematch?.newRoomCode && (
                      <button disabled={busy || !!room.rematch?.hasVoted} onClick={() => void voteRematch()} className="primary w-full mt-5 disabled:opacity-40">
                        {room.rematch?.hasVoted ? "You're ready · waiting for the table" : busy ? "Saving your vote…" : "Rematch · Play again"}
                      </button>
                    )}
                    {rematchPanel}
                    <button onClick={() => router.push("/")} className="secondary w-full mt-2">
                      Back to KARDEN
                    </button>
                  </section>
                ) : room.phase === "round_result" && room.roundResult ? (
                  <section className="panel result-panel p-5 mb-4">
                    <div className="round-outro-hero">
                      <div className="outro-sigil">♠</div>
                      <p className="eyebrow text-center mb-2">Round {room.round} · {room.roundResult.burst ? "The table turned" : "A clean call"}</p>
                      <h2 className="serif text-3xl text-center gold">Round complete</h2>
                      <p className="muted text-xs text-center mt-2">{room.roundResult.callerName} called with {room.roundResult.callerTotal}</p>
                      <div className="round-winner-line"><span>{room.roundResult.burst ? "ROUND WINNER" : "ROUND WINNER"}</span><strong>{room.players.find((p) => p.id === (room.roundResult?.burst ? room.roundResult.nextStarterId : room.roundResult?.callerId))?.name ?? room.roundResult.callerName}</strong></div>
                    </div>
                    {room.roundResult.burst && <p className="text-center text-sm text-amber-300 mt-2">Burst penalty +{room.roundResult.burstPenalty}</p>}
                    <div className="mt-5 space-y-2">
                      {room.roundResult.scores.map((s) => {
                        const p = room.players.find((x) => x.id === s.playerId);
                        return (
                          <div key={s.playerId} className="border-b border-white/5 pb-3">
                            <div className="flex justify-between text-sm">
                              <span>
                                {p?.name ?? "Player"} <span className="muted text-xs">({s.handTotal})</span>
                                {p?.eliminated && <span className="text-red-300 text-[10px] ml-2">OUT</span>}
                              </span>
                              <span className="gold text-xs">
                                +{s.added} · {p ? p.score - s.added : 0} → {p?.score ?? 0}
                              </span>
                            </div>
                            <div className="flex gap-1 mt-2">
                              {s.cards?.map((c) => (
                                <span key={c.id} className={`rounded-md bg-[#f5f0e4] px-1.5 py-1 text-[10px] font-bold ${c.suit === "H" || c.suit === "D" ? "text-red-700" : "text-black"}`}>
                                  {c.rank}
                                  {suitGlyph[c.suit]}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {room.roundResult.winnerId ? (
                      <>
                        <p className="text-center gold serif text-2xl mt-5">Round winner: {room.players.find((p) => p.id === room.roundResult?.winnerId)?.name}</p>
                        {room.status === "finished" && (
                          <div className="overall-outro-hero mt-6">
                            <div className="outro-trophy">♛</div>
                            <p className="eyebrow mb-2">The final hand has been played</p>
                            <h2 className="serif text-4xl gold">The Champion</h2>
                            <p className="overall-winner-name">{room.players.find((p) => p.id === room.roundResult?.winnerId)?.name}</p>
                            <p className="muted text-xs mt-2">KARDEN · Overall winner</p>
                          </div>
                        )}
                      </>
                    ) : room.roundResult.tie ? (
                      <>
                        <p className="text-center gold mt-5">It&apos;s a tie</p>
                        {room.status === "finished" && (
                          <div className="overall-outro-hero mt-6">
                            <div className="outro-trophy">♛</div>
                            <p className="eyebrow mb-2">The final hand has been played</p>
                            <h2 className="serif text-4xl gold">It&apos;s a tie</h2>
                            <p className="muted text-xs mt-2">KARDEN · A shared finish</p>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <p className="text-center muted text-xs mt-4">Next round starts with {room.players.find((p) => p.id === room.roundResult?.nextStarterId)?.name ?? "the next player"}</p>
                        <button disabled={busy} onClick={() => void action("karden_next_round")} className="primary w-full mt-4">
                          Deal next round
                        </button>
                      </>
                    )}
                    {room.status === "finished" && !room.rematch?.newRoomCode && (
                      <button disabled={busy || !!room.rematch?.hasVoted} onClick={() => void voteRematch()} className="primary w-full mt-4 disabled:opacity-40">
                        {room.rematch?.hasVoted ? "You're ready · waiting for the table" : busy ? "Saving your vote…" : "Rematch · Play again"}
                      </button>
                    )}
                    {room.status === "finished" && rematchPanel}
                  </section>
                ) : (
                  <>
                    <div className="flex items-center justify-between mb-4">
                      <div className="text-xs muted">
                        ROUND <b className="text-white">{room.round}</b>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => { setShowHostTools(false); setShowScores((v) => !v); }} className="secondary text-xs">
                          Scoreboard
                        </button>
                        {me?.isHost && (
                          <button onClick={() => { setShowScores(false); setShowHostTools((v) => !v); }} className="secondary text-xs gold">
                            Host
                          </button>
                        )}
                      </div>
                      <div className={`text-xs flex items-center gap-1 ${seconds <= 10 ? "text-red-300" : "gold"}`}>
                        <Clock size={13} />
                        {room.status === "paused" ? "Paused" : `${seconds}s`}
                      </div>
                    </div>
                    <section className="karden-table table-felt">
                      <div className={`table-players ${room.players.filter((p) => p.id !== room.me.id && !p.eliminated).length >= 6 ? "dense-seats" : room.players.filter((p) => p.id !== room.me.id && !p.eliminated).length >= 4 ? "compact-seats" : ""}`}>
                        {room.players
                          .filter((p) => p.id !== room.me.id && !p.eliminated)
                          .map((p) => (
                            <div key={p.id} className={`table-seat ${p.id === room.currentPlayerId ? "active-seat" : ""}`}>
                              <div className="seat-avatar">
                                <CharacterAvatar avatar={p.avatar} name={p.name} size={44} />
                                {p.isHost && (
                                  <span className="seat-crown">
                                    <Crown size={11} />
                                  </span>
                                )}
                              </div>
                              <span className="seat-name">{p.name}</span>
                              <span className="seat-score">{p.score}</span>
                              <div className="seat-cards">
                                {Array.from({
                                  length: Math.min(p.cardCount, 5),
                                }).map((_, i) => (
                                  <span className="mini-cardback" key={i} />
                                ))}
                              </div>
                            </div>
                          ))}
                      </div>
                      <div className="table-center">
                        <div className="table-piles">
                          <div className="pile-wrap">
                            <button
                              type="button"
                              disabled={!isTurn || busy || !!room.pendingPick}
                              onClick={() => void action("karden_take_card", { p_source: "draw" })}
                              className="cardback table-deck disabled:opacity-40 disabled:cursor-not-allowed"
                              aria-label="Draw a card from the deck"
                            >
                              <span>♠</span>
                            </button>
                            <span className="pile-caption">DRAW · {room.drawCount}</span>
                          </div>
                          <div className="pile-wrap">
                            {room.topDiscard ? (
                              <button
                                type="button"
                                disabled={!isTurn || !!room.pendingPick || busy}
                                onClick={() =>
                                  void action("karden_take_card", {
                                    p_source: "open",
                                  })
                                }
                                className={`playing-card discard-card table-open-card ${room.topDiscard.suit === "H" || room.topDiscard.suit === "D" ? "red" : ""}`}
                                aria-label={`Pick open ${room.topDiscard.rank} ${room.topDiscard.suit}`}
                              >
                                <b>{room.topDiscard.rank}</b>
                                <span>{suitGlyph[room.topDiscard.suit]}</span>
                              </button>
                            ) : (
                              <div className="table-open-card empty-pile" />
                            )}
                            <span className="pile-caption">OPEN CARD</span>
                          </div>
                        </div>
                        <div className={`turn-pill ${seconds <= 10 && isTurn ? "turn-urgent" : ""}`}>
                          <span>{isTurn ? "Your Turn" : "Table Turn"}</span>
                          <b>
                            <Clock size={14} />
                            {room.status === "paused" ? "Paused" : `${seconds.toString().padStart(2, "0")}s`}
                          </b>
                        </div>
                        {canCall ? (
                          <button disabled={busy} onClick={() => void action("karden_call")} className="call-cta">
                            <span>♠</span> CALL
                          </button>
                        ) : (
                          <div className="call-placeholder">{isTurn ? (room.pendingPick ? "Choose your discard" : "Your move") : "Waiting for the table"}</div>
                        )}
                        {canCall && <p className="call-hint">Call before drawing · limit {room.config.callThreshold}</p>}
                      </div>
                      <div className={`self-seat ${isTurn ? "self-seat-active" : ""}`}>
                        <div className="seat-avatar">
                          <CharacterAvatar avatar={me?.avatar ?? "character-01"} name={me?.name ?? "You"} size={52} />
                        </div>
                        <span className="seat-name">{me?.name ?? "You"}</span>
                        <span className="seat-score">{me?.score ?? 0}</span>
                        <div className="seat-cards">
                          {Array.from({
                            length: Math.min(room.me.hand.length, 6),
                          }).map((_, i) => (
                            <span className="mini-cardback" key={i} />
                          ))}
                        </div>
                      </div>
                    </section>
                    <div className="mt-4">
                      <div className="flex justify-between items-center mb-2">
                        <span className="eyebrow">Your hand · {room.handTotal} points</span>
                        <span className="text-[10px] muted">{room.me.hand.length} cards</span>
                      </div>
                      <div className="hand-fan flex justify-center -space-x-3 overflow-x-auto py-3 px-1">
                        {sortedHand.map((card) => (
                          <PlayingCard key={card.id} card={card} selected={selected.includes(card.id)} disabled={!isTurn || !room.pendingPick || (selectedCards.length > 0 && card.rank !== selectedCards[0].rank && !selected.includes(card.id))} onClick={() => toggle(card.id)} />
                        ))}
                      </div>
                    </div>
                    <div className="table-actions">
                      <p className="action-hint">{!isTurn ? "Waiting for another player" : room.pendingPick ? "Select cards of the same rank to discard" : "Draw a card or pick the open card"}</p>
                      <div className="action-buttons action-buttons-two">
                        <button type="button" onClick={() => setHandSort((v) => (v === "rank" ? "suit" : "rank"))} className="lounge-action">
                          <span>↕</span> Sort
                        </button>
                        <button
                          type="button"
                          disabled={!isTurn || busy || !room.pendingPick || selected.length === 0 || !sameRank}
                          onClick={() =>
                            void action("karden_discard_cards", {
                              p_card_ids: selected,
                            })
                          }
                          className="lounge-action lounge-action-gold"
                        >
                          <Shield size={17} /> Discard
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
            {showChat && (
              <section className="panel p-4 mt-4">
                <div className="flex justify-between items-center mb-3">
                  <p className="eyebrow">Table chat</p>
                  <button onClick={() => setShowChat(false)} className="muted text-xs">
                    Close
                  </button>
                </div>
                <SharedChat messages={(room.messages ?? []).map((m) => ({id:m.id,userId:m.playerId,name:m.name,body:m.body,createdAt:m.createdAt,kind:m.kind,avatar:room.players.find(player => player.id === m.playerId)?.avatar}))} currentUserId={room.me.id} currentUserName={room.players.find(player => player.id === room.me.id)?.name || "You"} currentUserAvatar={room.players.find(player => player.id === room.me.id)?.avatar} draft={chatText} onDraftChange={setChatText} onSend={message => sendChat(message,"text")} onReaction={reaction => sendChat(reaction,"reaction")} busy={busy} maxLength={240} emptyMessage="No messages yet. Break the ice."/>
                
              </section>
            )}
            {showScores && (
              <section role="dialog" aria-modal="true" aria-label="Scoreboard" className="panel fixed inset-x-4 bottom-4 z-50 mx-auto max-w-lg p-4 max-h-[70dvh] overflow-y-auto shadow-2xl">
                <div className="flex justify-between mb-3">
                  <p className="eyebrow">Cumulative scores</p>
                  <button onClick={() => setShowScores(false)} className="muted text-xs">
                    Close
                  </button>
                </div>
                {room.players
                  .slice()
                  .sort((a, b) => a.score - b.score)
                  .map((p) => (
                    <div key={p.id} className="flex justify-between text-xs py-2 border-b border-white/5">
                      <span>
                        {p.name}
                        {p.eliminated ? " · OUT" : ""}
                      </span>
                      <b className="gold">
                        {p.score} / {room.config.maxScore}
                      </b>
                    </div>
                  ))}
              </section>
            )}
            {showHostTools && me?.isHost && (
              <section role="dialog" aria-modal="true" aria-label="Host controls" className="panel fixed inset-x-4 bottom-4 z-50 mx-auto max-w-lg p-4 max-h-[70dvh] overflow-y-auto shadow-2xl">
                <div className="flex justify-between items-center mb-3">
                  <p className="eyebrow">Host controls</p>
                  <button onClick={() => setShowHostTools(false)} className="muted text-xs">
                    Close
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {room.status === "paused" ? (
                    <button onClick={() => void action("karden_resume_room")} className="primary text-xs">
                      Resume timer
                    </button>
                  ) : (
                    <button onClick={() => void action("karden_pause_room")} disabled={room.status !== "playing"} className="secondary text-xs">
                      Pause timer
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (confirm("End this room for everyone?")) void action("karden_end_room");
                    }}
                    className="secondary text-xs text-red-300"
                  >
                    End room
                  </button>
                </div>
                <div className="mt-4 space-y-2">
                  {room.players
                    .filter((p) => p.id !== room.me.id && !p.eliminated)
                    .map((p) => (
                      <div key={p.id} className="flex justify-between items-center text-xs">
                        <span>{p.name}</span>
                        <button
                          onClick={() =>
                            void action("karden_kick_player", {
                              p_player_id: p.id,
                            })
                          }  className="text-red-300 border border-red-900/50 rounded-lg px-2 py-1"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                </div>
              </section>
            )}
            <p className="text-center muted text-[10px] mt-5 tracking-wider uppercase">{room.lastAction ?? "KARDEN · Private table"}</p>
          </>
        )}
      </div>
    </main>
  );
}