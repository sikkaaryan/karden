"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, X } from "lucide-react";
import { ensureGuest, supabase } from "@/lib/supabase";

type RoomInvite = { id:string; roomCode:string; inviterName:string; createdAt:string };
type GameType = "blackjack" | "teen_patti" | "uno" | "tic_tac_toe" | "rock_paper_scissors";
type GameInvite = { id:string; gameType:GameType; roomCode:string; inviterName:string; inviterAvatar?:string; createdAt:string };
type Profile = { displayName?:string; avatar?:string };

const GAME_ROUTES:Record<GameType,string> = {
  blackjack:"/games/blackjack",
  teen_patti:"/games/teen-patti",
  uno:"/games/uno",
  tic_tac_toe:"/games/tic-tac-toe",
  rock_paper_scissors:"/games/rock-paper-scissors",
};
const GAME_LABELS:Record<GameType,string> = {
  blackjack:"Blackjack",teen_patti:"Teen Patti",uno:"UNO",
  tic_tac_toe:"Tic Tac Toe",rock_paper_scissors:"Rock Paper Scissors",
};

export function RoomInviteListener() {
  const router = useRouter();
  const [invites,setInvites] = useState<RoomInvite[]>([]);
  const [gameInvites,setGameInvites] = useState<GameInvite[]>([]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [dismissed,setDismissed] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    let running = false;
    const poll = async () => {
      if (running) return;
      running = true;
      try {
        await ensureGuest();
        const db = supabase();
        const [kardenResult,gameResult] = await Promise.all([
          db.rpc("karden_room_invites"),
          (async () => {
            try {
              return await db.rpc("karden_game_room_invites");
            } catch {
              return { data: { incoming: [] }, error: null };
            }
          })(),
        ]);
        if (kardenResult.error) throw kardenResult.error;
        if (active) {
          setInvites(((kardenResult.data?.incoming ?? []) as RoomInvite[]).filter(invite => !dismissed.includes(invite.id)));
          setGameInvites((((gameResult as {data?:{incoming?:GameInvite[]}}|null)?.data?.incoming ?? []) as GameInvite[]).filter(invite => !dismissed.includes(invite.id)));
          setError("");
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Could not check game invitations.");
      } finally { running = false; }
    };
    void poll();
    const timer = window.setInterval(() => void poll(),5000);
    return () => { active = false; window.clearInterval(timer); };
  },[dismissed]);

  async function respond(invite:RoomInvite,accept:boolean) {
    setBusy(true); setError("");
    try {
      const db = supabase();
      if (accept) {
        const {data:profile,error:profileError} = await db.rpc("karden_my_profile");
        if (profileError) throw profileError;
        const p = profile as Profile;
        if (!p?.displayName?.trim()) throw new Error("Set your display name in your profile before joining.");
        const {data:joined,error:joinError} = await db.rpc("karden_join_room",{
          p_code:invite.roomCode,p_name:p.displayName.trim(),p_avatar:p.avatar || "ace"
        });
        if (joinError) throw joinError;
        const {error:responseError} = await db.rpc("karden_respond_room_invite",{p_invite_id:invite.id,p_accept:true});
        if (responseError) throw responseError;
        router.push("/room/" + (joined?.code ?? invite.roomCode));
        return;
      }
      const {error:responseError} = await db.rpc("karden_respond_room_invite",{p_invite_id:invite.id,p_accept:false});
      if (responseError) throw responseError;
      setDismissed(current => [...current,invite.id]);
      setInvites(current => current.filter(item => item.id !== invite.id));
    } catch(e) {
      setError(e instanceof Error ? e.message : "Could not respond to this invitation.");
    } finally { setBusy(false); }
  }

  async function respondGame(invite:GameInvite,accept:boolean) {
    setBusy(true); setError("");
    try {
      const db = supabase();
      if (accept) {
        const {data:profile,error:profileError} = await db.rpc("karden_my_profile");
        if (profileError) throw profileError;
        const p = profile as Profile;
        const playerName = p?.displayName?.trim();
        if (!playerName) throw new Error("Set your display name in your profile before joining.");
        const joinCalls:Record<GameType,{name:string;args:Record<string,unknown>}> = {
          blackjack:{name:"blackjack_join_table",args:{p_code:invite.roomCode,p_name:playerName}},
          teen_patti:{name:"teen_patti_join",args:{p_code:invite.roomCode,p_name:playerName,p_avatar:p?.avatar || "ace"}},
          uno:{name:"uno_join_room",args:{p_name:playerName,p_code:invite.roomCode}},
          tic_tac_toe:{name:"karden_game3_join",args:{p_code:invite.roomCode,p_name:playerName}},
          rock_paper_scissors:{name:"karden_game5_join",args:{p_code:invite.roomCode,p_name:playerName}},
        };
        const call = joinCalls[invite.gameType];
        const {error:joinError} = await db.rpc(call.name,call.args);
        if (joinError) throw joinError;
        const {error:responseError} = await db.rpc("karden_respond_game_room_invite",{p_invite_id:invite.id,p_accept:true});
        if (responseError) throw responseError;
        const route = GAME_ROUTES[invite.gameType];
        router.push(route + "?room=" + encodeURIComponent(invite.roomCode) + "&joined=1");
        return;
      }
      const {error:responseError} = await db.rpc("karden_respond_game_room_invite",{p_invite_id:invite.id,p_accept:false});
      if (responseError) throw responseError;
      setDismissed(current => [...current,invite.id]);
      setGameInvites(current => current.filter(item => item.id !== invite.id));
    } catch(e) {
      setError(e instanceof Error ? e.message : "Could not respond to this invitation.");
    } finally { setBusy(false); }
  }

  if (!invites.length && !gameInvites.length && !error) return null;
  return <div className="fixed z-[1200] left-3 right-3 bottom-[max(16px,env(safe-area-inset-bottom))] mx-auto max-w-md space-y-2" aria-live="polite">
    {invites.map(invite => <section key={invite.id} className="rounded-2xl border border-[#c9a96e]/70 bg-[#0b1a12] p-4 shadow-2xl">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#c9a96e]/50 text-[#d7bd83]"><Bell size={18}/></span>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">KARDEN invitation</p>
          <p className="mt-1 text-sm"><strong>{invite.inviterName}</strong> invited you to join a KARDEN table.</p>
          <p className="muted mt-1 text-[10px] tracking-widest">ROOM {invite.roomCode}</p>
        </div>
        <button type="button" disabled={busy} onClick={() => void respond(invite,false)} aria-label="Decline invitation" className="muted p-1"><X size={17}/></button>
      </div>
      <button type="button" disabled={busy} onClick={() => void respond(invite,true)} className="primary mt-3 flex w-full items-center justify-center gap-2 text-sm disabled:opacity-50">{busy ? "Joining…" : "Accept & join table"} <Check size={16}/></button>
    </section>)}
    {gameInvites.map(invite => <section key={invite.id} className="rounded-2xl border border-[#c9a96e]/70 bg-[#0b1a12] p-4 shadow-2xl">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#c9a96e]/50 text-[#d7bd83]"><Bell size={18}/></span>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">{GAME_LABELS[invite.gameType]} invitation</p>
          <p className="mt-1 text-sm"><strong>{invite.inviterName}</strong> invited you to play {GAME_LABELS[invite.gameType]}.</p>
          <p className="muted mt-1 text-[10px] tracking-widest">ROOM {invite.roomCode}</p>
        </div>
        <button type="button" disabled={busy} onClick={() => void respondGame(invite,false)} aria-label="Decline invitation" className="muted p-1"><X size={17}/></button>
      </div>
      <button type="button" disabled={busy} onClick={() => void respondGame(invite,true)} className="primary mt-3 flex w-full items-center justify-center gap-2 text-sm disabled:opacity-50">{busy ? "Joining…" : "Accept & join game"} <Check size={16}/></button>
    </section>)}
    {error && <p className="rounded-xl border border-red-900/60 bg-[#230d0d] p-3 text-xs text-red-200">{error}</p>}
  </div>;
}
