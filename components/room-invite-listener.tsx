"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, X } from "lucide-react";
import { ensureGuest, supabase } from "@/lib/supabase";

type RoomInvite = { id:string; roomCode:string; inviterName:string; createdAt:string };
type Profile = { displayName?:string; avatar?:string };

export function RoomInviteListener() {
  const router = useRouter();
  const [invites,setInvites] = useState<RoomInvite[]>([]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [dismissed,setDismissed] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      await ensureGuest();
      const {data,error} = await supabase().rpc("karden_room_invites");
      if (error) throw error;
      const incoming = (data?.incoming ?? []) as RoomInvite[];
      setInvites(incoming.filter(invite => !dismissed.includes(invite.id)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not check game invitations.");
    }
  },[dismissed]);

  useEffect(() => {
    let active = true;
    let running = false;
    const poll = async () => {
      if (running) return;
      running = true;
      try {
        await ensureGuest();
        const {data,error} = await supabase().rpc("karden_room_invites");
        if (error) throw error;
        if (active) {
          const incoming = (data?.incoming ?? []) as RoomInvite[];
          setInvites(incoming.filter(invite => !dismissed.includes(invite.id)));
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
          p_code:invite.roomCode,
          p_name:p.displayName.trim(),
          p_avatar:p.avatar || "ace"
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

  if (!invites.length && !error) return null;
  return <div className="fixed z-[1200] left-3 right-3 bottom-[max(16px,env(safe-area-inset-bottom))] mx-auto max-w-md space-y-2" aria-live="polite">
    {invites.map(invite => <section key={invite.id} className="rounded-2xl border border-[#c9a96e]/70 bg-[#0b1a12] p-4 shadow-2xl">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#c9a96e]/50 text-[#d7bd83]"><Bell size={18}/></span>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">KARDEN invitation</p>
          <p className="mt-1 text-sm"><strong>{invite.inviterName}</strong> invited you to join a table.</p>
          <p className="muted mt-1 text-[10px] tracking-widest">ROOM {invite.roomCode}</p>
        </div>
        <button type="button" disabled={busy} onClick={() => void respond(invite,false)} aria-label="Decline invitation" className="muted p-1"><X size={17}/></button>
      </div>
      <button type="button" disabled={busy} onClick={() => void respond(invite,true)} className="primary mt-3 flex w-full items-center justify-center gap-2 text-sm disabled:opacity-50">{busy ? "Joining…" : "Accept & join table"} <Check size={16}/></button>
    </section>)}
    {error && <p className="rounded-xl border border-red-900/60 bg-[#230d0d] p-3 text-xs text-red-200">{error}</p>}
  </div>;
}
