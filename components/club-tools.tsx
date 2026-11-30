"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, UserPlus, Users, Share2 } from "lucide-react";
import { ensureGuest, supabase } from "@/lib/supabase";
import { toStoredAvatar } from "@/components/character-avatar";

type Friend = { userId: string; name: string; avatar: string; friendCode: string };
type FriendList = { friends: Friend[]; incoming: Friend[]; outgoing: Friend[] };
type Profile = { friendCode: string };
type TeenPattiInvite = { id:string; roomCode:string; inviterName:string; inviterAvatar:string; createdAt:string };

export function ClubTools({ displayName, avatar }: { displayName: string; avatar: string }) {
  const [expanded, setExpanded] = useState(false);
  const [friendCode, setFriendCode] = useState("");
  const [myCode, setMyCode] = useState("");
  const [friends, setFriends] = useState<FriendList>({ friends: [], incoming: [], outgoing: [] });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tableInvites, setTableInvites] = useState<TeenPattiInvite[]>([]);

  const load = useCallback(async () => {
    try {
      await ensureGuest();
      const db = supabase();
      if (displayName.trim()) {
        const { error: profileError } = await db.rpc("karden_update_profile", {
          p_display_name: displayName.trim(),
          p_avatar: toStoredAvatar(avatar),
        });
        if (profileError) throw profileError;
      }
      const [profile, list] = await Promise.all([
        db.rpc("karden_my_profile"),
        db.rpc("karden_friend_list"),
      ]);
      if (profile.error) throw profile.error;
      if (list.error) throw list.error;
      setMyCode((profile.data as Profile).friendCode ?? "");
      setFriends(list.data as FriendList);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your club details.");
    }
  }, [displayName, avatar]);

  useEffect(() => { if (!expanded) return; void load(); const poll = window.setInterval(() => void load(), 12000); return () => window.clearInterval(poll); }, [expanded, load]);


  const loadTableInvites = useCallback(async () => {
    try { const {data,error}=await supabase().rpc("teen_patti_invites"); if(!error)setTableInvites((data?.incoming||[]) as TeenPattiInvite[]); } catch {}
  }, []);
  useEffect(()=>{void loadTableInvites();const timer=window.setInterval(()=>void loadTableInvites(),7000);return()=>window.clearInterval(timer);},[loadTableInvites]);
  async function respondTableInvite(id:string,accept:boolean){setBusy(true);setError("");try{const {data,error}=await supabase().rpc("teen_patti_respond_invite",{p_invite_id:id,p_accept:accept});if(error)throw error;setTableInvites(v=>v.filter(i=>i.id!==id));if(accept&&data?.roomCode)window.location.assign("/games/teen-patti?room="+data.roomCode+"&accept=1");else setMessage("Invitation declined.");}catch(e){setError(e instanceof Error?e.message:"Could not respond to invitation.");}finally{setBusy(false);}}

  async function addFriend() {
    setBusy(true); setError(""); setMessage("");
    try {
      const { data, error } = await supabase().rpc("karden_add_friend", { p_friend_code: friendCode.trim().toUpperCase() });
      if (error) throw error;
      setMessage(data?.message ?? "Friend request sent.");
      setFriendCode("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add that friend.");
    } finally { setBusy(false); }
  }

  async function respond(userId: string, accept: boolean) {
    setBusy(true); setError(""); setMessage("");
    try {
      const { error } = await supabase().rpc("karden_respond_friend_request", { p_requester_id: userId, p_accept: accept });
      if (error) throw error;
      setMessage(accept ? "Friend added to your club." : "Request declined.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update friend request.");
    } finally { setBusy(false); }
  }

  async function invite() {
    const inviteText = `Join me on KARDEN — The Private Card Club. Add me with friend code ${myCode}: ${window.location.origin}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Join me on KARDEN", text: inviteText });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteText);
        setMessage("Invite copied. Send it to your friends.");
      } else {
        throw new Error("Sharing is not available in this browser.");
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      setError(e instanceof Error ? e.message : "Could not share the invite.");
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(myCode);
      setMessage("Your friend code is copied.");
    } catch {
      setError("Could not copy the code. You can select it and copy manually.");
    }
  }

  return (
    <section className="panel w-full max-w-md mt-4">
      <button type="button" onClick={() => setExpanded((v) => !v)} className="w-full flex items-center justify-between p-4 text-left">
        <span className="flex items-center gap-2 text-sm"><Users size={16} className="gold"/> Friends {tableInvites.length>0&&<span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] text-emerald-300">{tableInvites.length} invite{tableInvites.length===1?"":"s"}</span>}</span>
        <span className="gold text-xs">{expanded ? "Close" : "Open"}</span>
      </button>
      {tableInvites.length>0&&<div className="mx-4 mb-3 rounded-xl border border-[#c9a96e]/30 bg-[#c9a96e]/[.06] p-3"><p className="eyebrow mb-2">Teen Patti invitations</p><div className="space-y-2">{tableInvites.map(invite=><div key={invite.id} className="flex items-center gap-2"><span className="min-w-0 flex-1 text-sm"><b>{invite.inviterName}</b> invited you to room <b>{invite.roomCode}</b></span><button type="button" disabled={busy} onClick={()=>void respondTableInvite(invite.id,true)} className="primary !px-3 !py-2 text-xs">Accept</button><button type="button" disabled={busy} onClick={()=>void respondTableInvite(invite.id,false)} className="secondary !px-2 !py-2 text-xs">Decline</button></div>)}</div></div>}
      {expanded && <div className="px-4 pb-4 space-y-4">
        <div className="rounded-xl border border-[var(--line)] bg-white/[.025] p-3">
          <p className="eyebrow mb-2">Your KARDEN friend code</p>
          <div className="flex items-center gap-2">
            <strong className="serif text-2xl tracking-[.2em] gold flex-1">{myCode || "---------"}</strong>
            <button type="button" className="secondary !p-2" onClick={() => void copyCode()} disabled={!myCode} aria-label="Copy friend code"><Copy size={15}/></button>
          </div>
          <button type="button" onClick={() => void invite()} className="secondary w-full mt-3 flex justify-center items-center gap-2 text-xs"><Share2 size={14}/> Invite friends</button>
        </div>

        <div>
          <p className="eyebrow mb-2">Add a friend</p>
          <div className="flex gap-2">
            <input className="field min-w-0 uppercase tracking-[.18em]" maxLength={10} placeholder="FRIEND CODE" value={friendCode} onChange={(e) => setFriendCode(e.target.value.toUpperCase())}/>
            <button type="button" disabled={busy || friendCode.trim().length < 6} onClick={() => void addFriend()} className="primary !px-3 disabled:opacity-40" aria-label="Add friend"><UserPlus size={17}/></button>
          </div>
        </div>

        {friends.incoming.length > 0 && <div>
          <p className="eyebrow mb-2">Friend requests</p>
          <div className="space-y-2">{friends.incoming.map((f) => <div key={f.userId} className="flex items-center gap-2 rounded-lg bg-white/[.035] p-2">
            <span className="text-sm flex-1">{f.name}</span>
            <button type="button" disabled={busy} onClick={() => void respond(f.userId, true)} className="text-xs gold px-2 py-1"><Check size={14}/></button>
            <button type="button" disabled={busy} onClick={() => void respond(f.userId, false)} className="text-xs muted px-2 py-1">Decline</button>
          </div>)}</div>
        </div>}

        <div>
          <p className="eyebrow mb-2">Your friends · {friends.friends.length}</p>
          {friends.friends.length ? <div className="space-y-2">{friends.friends.map((f) => <div key={f.userId} className="flex items-center justify-between rounded-lg bg-white/[.035] p-2 text-sm"><span>{f.name}</span><span className="text-[10px] muted">FRIEND</span></div>)}</div> : <p className="muted text-xs">Your club is waiting for its first friend.</p>}
          {friends.outgoing.length > 0 && <p className="muted text-xs mt-2">Waiting for {friends.outgoing.map((f) => f.name).join(", ")}</p>}
        </div>

        {message && <p className="text-xs text-emerald-300">{message}</p>}
        {error && <p className="text-xs text-red-300">{error}</p>}
      </div>}
    </section>
  );
}
