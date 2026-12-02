"use client";

import { useEffect, useState } from "react";
import { Copy, Share2, Users } from "lucide-react";
import { CharacterAvatar } from "@/components/character-avatar";
import { ensureGuest, supabase } from "@/lib/supabase";
import { shareGameInvite } from "@/lib/game-invites";

type GameType = "blackjack" | "teen_patti" | "uno" | "tic_tac_toe" | "rock_paper_scissors";
type Friend = { userId: string; name: string; avatar: string };
type Props = {
  gameType: GameType;
  gameName: string;
  route: string;
  code: string;
  isHost: boolean;
  canInvite: boolean;
  variant?: "blackjack" | "teen-patti" | "uno" | "tic-tac-toe" | "rock-paper-scissors";
  onError?: (message: string) => void;
};

export function GameFriendsInvitePanel({ gameType, gameName, route, code, isHost, canInvite, variant = "blackjack", onError }: Props) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [expanded, setExpanded] = useState(true);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [shareLabel, setShareLabel] = useState("Share invite");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    if (!isHost || !canInvite || !code) return;
    setLoading(true);
    void (async () => {
      try {
        await ensureGuest();
        const { data, error } = await supabase().rpc("karden_friend_list");
        if (error) throw error;
        if (active) setFriends((data?.friends ?? []) as Friend[]);
      } catch (e) {
        if (active) setLoadError(e instanceof Error ? e.message : "Could not load your friends.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [isHost, canInvite, code]);

  async function copyValue(value: string, kind: "code" | "link") {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      onError?.("Clipboard access is unavailable in this browser.");
    }
  }

  async function share() {
    try {
      const result = await shareGameInvite(gameName, route, code);
      setShareLabel(result === "shared" ? "Invite shared" : "Link copied");
      window.setTimeout(() => setShareLabel("Share invite"), 1800);
    } catch (e) {
      if (e instanceof Error && e.name !== "AbortError") onError?.(e.message || "Could not share this invite.");
    }
  }

  async function invite(friend: Friend) {
    setSending(friend.userId);
    setLoadError("");
    try {
      const { error } = await supabase().rpc("karden_send_game_room_invite", {
        p_game_type: gameType,
        p_code: code,
        p_friend_id: friend.userId,
      });
      if (error) throw error;
      setSent(current => current.includes(friend.userId) ? current : [...current, friend.userId]);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not send this invitation.");
    } finally {
      setSending(null);
    }
  }

  if (!isHost || !canInvite) return null;
  return (
    <section className={`game-friends-invite game-friends-invite--${variant}`}>
      <div className="game-friends-invite__heading">
        <div><p className="game-friends-invite__eyebrow">YOUR KARDEN FRIENDS</p><p className="game-friends-invite__subtitle">Invite an accepted friend straight to this {gameName.toLowerCase()} room.</p></div>
        <button type="button" className="game-friends-invite__toggle" onClick={() => setExpanded(value => !value)}>{expanded ? "Hide" : "Invite friends"}</button>
      </div>
      {expanded && <div className="game-friends-invite__body">
        {loading ? <p className="game-friends-invite__empty">Loading your friends…</p> : friends.length ? friends.map(friend => (
          <div key={friend.userId} className="game-friends-invite__friend">
            <CharacterAvatar avatar={friend.avatar || "ace"} name={friend.name} size={44} className="rounded-full shrink-0"/>
            <span className="game-friends-invite__name">{friend.name}</span>
            <button type="button" disabled={!!sending || sent.includes(friend.userId)} onClick={() => void invite(friend)}>{sending === friend.userId ? "Sending…" : sent.includes(friend.userId) ? "Invited" : "Invite"}</button>
          </div>
        )) : <p className="game-friends-invite__empty">{loadError || "No accepted friends yet. Add friends from Friends & account on the home screen."}</p>}
        {loadError && friends.length > 0 && <p className="game-friends-invite__error" role="alert">{loadError}</p>}
      </div>}
      <div className="game-friends-invite__sharing">
        <div><span>ROOM CODE</span><strong>{code}</strong></div>
        <button type="button" onClick={() => void copyValue(code, "code")}><Copy size={15}/>{copied === "code" ? "Copied" : "Copy code"}</button>
        <button type="button" onClick={() => void share()}><Share2 size={15}/>{shareLabel}</button>
        <button type="button" onClick={() => void copyValue(new URL(route + "?room=" + encodeURIComponent(code), window.location.origin).toString(), "link")}><Users size={15}/>{copied === "link" ? "Link copied" : "Copy link"}</button>
      </div>
    </section>
  );
}
