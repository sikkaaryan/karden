"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, UserPlus, Users, Share2, Trash2, X } from "lucide-react";
import { ensureGuest, supabase } from "@/lib/supabase";
import { toStoredAvatar } from "@/components/character-avatar";

type Friend = { userId: string; name: string; avatar: string; friendCode: string };
type FriendList = { friends: Friend[]; incoming: Friend[]; outgoing: Friend[] };
type Profile = { friendCode: string };

export function ClubTools({ displayName, avatar }: { displayName: string; avatar: string }) {
  const [expanded, setExpanded] = useState(false);
  const [friendCode, setFriendCode] = useState("");
  const [myCode, setMyCode] = useState("");
  const [friends, setFriends] = useState<FriendList>({ friends: [], incoming: [], outgoing: [] });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [removeConfirm, setRemoveConfirm] = useState<Friend | null>(null);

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

  async function removeFriend(friend: Friend) {
    setBusy(true); setError(""); setMessage("");
    try {
      const { error } = await supabase().rpc("karden_remove_friend", { p_friend_id: friend.userId });
      if (error) throw error;
      setRemoveConfirm(null);
      setMessage(`${friend.name} was removed from your friends.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove this friend.");
    } finally { setBusy(false); }
  }

  async function invite() {
    const inviteUrl = `${window.location.origin}/?friend=${encodeURIComponent(myCode)}`;
    const inviteText = "Join me on KARDEN — The Private Card Club. Become my friend and let’s play together!";
    try {
      if (navigator.share) {
        await navigator.share({ title: "Join me on KARDEN", text: inviteText, url: inviteUrl });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${inviteText} ${inviteUrl}`);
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
        <span className="flex items-center gap-2 text-sm"><Users size={16} className="gold"/> Friends</span>
        <span className="gold text-xs">{expanded ? "Close" : "Open"}</span>
      </button>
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
          {friends.friends.length ? <div className="space-y-2">{friends.friends.map((f) => <div key={f.userId} className="rounded-lg bg-white/[.035] p-2 text-sm">
            <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{f.name}</span><button type="button" disabled={busy} onClick={() => setRemoveConfirm(f)} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-red-300 hover:bg-red-400/10 disabled:opacity-40" aria-label={`Remove ${f.name} from friends`}><Trash2 size={13}/> Remove</button></div>
            {removeConfirm?.userId === f.userId && <div className="mt-2 rounded-lg border border-red-400/20 bg-red-400/[.06] p-2">
              <p className="text-xs text-red-100">Remove {f.name} from your friends? You can send a new friend request later.</p>
              <div className="mt-2 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setRemoveConfirm(null)} className="flex items-center gap-1 px-2 py-1 text-xs muted"><X size={13}/> Cancel</button><button type="button" disabled={busy} onClick={() => void removeFriend(f)} className="rounded-lg bg-red-500/20 px-3 py-1 text-xs text-red-200 disabled:opacity-40">{busy ? "Removing…" : "Confirm remove"}</button></div>
            </div>}
          </div>)}</div> : <p className="muted text-xs">Your club is waiting for its first friend.</p>}
          {friends.outgoing.length > 0 && <p className="muted text-xs mt-2">Waiting for {friends.outgoing.map((f) => f.name).join(", ")}</p>}
        </div>

        {message && <p className="text-xs text-emerald-300">{message}</p>}
        {error && <p className="text-xs text-red-300">{error}</p>}
      </div>}
    </section>
  );
}
