"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Send, RotateCcw } from "lucide-react";
import { CharacterAvatar } from "@/components/character-avatar";

export type SharedChatMessage = {
  id: string;
  userId: string;
  name: string;
  body: string;
  createdAt: string;
  kind?: "text" | "reaction";
  avatar?: string;
};

type PendingMessage = SharedChatMessage & {
  status: "sending" | "sent" | "failed";
  baselineMessageIds: string[];
};

const QUICK_EMOJIS = ["👍", "😂", "🔥", "👏", "❤️", "😮"] as const;
const QUICK_MESSAGES = ["Nice move!", "Good game!", "Well played!"] as const;

function isPendingDelivered(pending: PendingMessage | null, messages: SharedChatMessage[]) {
  if (!pending) return false;
  const baselineIds = new Set(pending.baselineMessageIds);
  return messages.some(message =>
    message.userId === pending.userId &&
    message.body === pending.body &&
    !baselineIds.has(message.id)
  );
}

type SharedChatProps = {
  messages: SharedChatMessage[];
  currentUserId: string;
  currentUserName?: string;
  currentUserAvatar?: string;
  draft: string;
  onDraftChange: (value: string) => void;
  onSend: (message: string) => Promise<void> | void;
  onReaction?: (reaction: string) => Promise<void> | void;
  placeholder?: string;
  maxLength?: number;
  emptyMessage?: string;
  busy?: boolean;
};

export function SharedChat({
  messages, currentUserId, currentUserName = "You", currentUserAvatar, draft, onDraftChange, onSend, onReaction,
  placeholder = "Message everyone at the table…", maxLength = 300,
  emptyMessage = "No messages yet. Say hello!", busy = false,
}: SharedChatProps) {
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [pending, setPending] = useState<PendingMessage | null>(null);
  const sendingLock = useRef(false);
  const sendSequence = useRef(0);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  useEffect(() => {
    if (isPendingDelivered(pending, messages)) {
      setPending(null);
      // A late realtime/snapshot echo is authoritative even if the original RPC timed out.
      setSendError("");
    }
  }, [messages, pending]);

  async function sendMessage(body: string, kind: "text" | "reaction" = "text") {
    const message = body.trim();
    // State updates are asynchronous; the ref prevents two taps in the same render
    // from starting duplicate RPCs before the disabled state reaches the buttons.
    if (!message || sendingLock.current || busy) return;
    sendingLock.current = true;
    const startedAt = Date.now();
    const attemptId = ++sendSequence.current;
    const pendingMessage: PendingMessage = {
      id: `pending-${startedAt}-${attemptId}`,
      userId: currentUserId,
      name: currentUserName,
      body: message,
      createdAt: new Date(startedAt).toISOString(),
      status: "sending",
      kind,
      baselineMessageIds: messages.map(message => message.id),
    };
    setSending(true);
    setSendError("");
    setPending(pendingMessage);
    try {
      if (kind === "reaction" && onReaction) await onReaction(message);
      else await onSend(message);
      setPending(current => current?.id === pendingMessage.id ? { ...current, status: "sent" } : current);
      if (draft.trim() === message) onDraftChange("");
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Could not send message. Please try again.";
      // A room snapshot may confirm delivery while the original RPC is still pending.
      // Never turn that authoritative echo back into a failed row when the late
      // transport rejection arrives afterwards.
      if (isPendingDelivered(pendingMessage, messagesRef.current)) {
        setPending(current => current?.id === pendingMessage.id ? null : current);
        setSendError("");
      } else {
        setSendError(detail);
        setPending(current => current?.id === pendingMessage.id ? { ...current, status: "failed" } : current);
      }
    } finally {
      sendingLock.current = false;
      setSending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && draft.trim()) void sendMessage(draft);
  }

  const pendingAlreadyDelivered = isPendingDelivered(pending, messages);

  return <div className="space-y-3">
    <div aria-live="polite" aria-relevant="additions text" className="max-h-52 overflow-y-auto space-y-2">
      {messages.length || (pending && !pendingAlreadyDelivered) ? <>
        {messages.map(message => <div key={message.id} className="flex min-w-0 items-start gap-2 text-xs">
          {message.avatar && <CharacterAvatar avatar={message.avatar} name={message.name} size={26} className="mt-0.5 shrink-0" />}
          <span className="shrink-0 font-semibold text-[#d7bd83]">{message.userId === currentUserId ? "You" : message.name}</span>
          <span className={message.kind === "reaction" ? "text-lg" : "min-w-0 break-words text-[#d8ddd5]"}>{message.body}</span>
          <time className="ml-auto shrink-0 text-[10px] text-[#929b91]">{new Date(message.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</time>
        </div>)}
        {pending && !pendingAlreadyDelivered && <div key={pending.id} className="flex min-w-0 items-start gap-2 text-xs" aria-label={pending.status === "failed" ? "Message failed to send" : pending.status === "sent" ? "Message sent" : "Message sending"}>
          {currentUserAvatar && <CharacterAvatar avatar={currentUserAvatar} name={currentUserName} size={26} className="mt-0.5 shrink-0" />}
          <span className="shrink-0 font-semibold text-[#d7bd83]">You</span>
          <span className="min-w-0 break-words text-[#d8ddd5]">{pending.body}</span>
          <span className="ml-auto flex shrink-0 items-center gap-1 text-[10px] text-[#929b91]">
            {pending.status === "sending" ? "Sending…" : pending.status === "sent" ? "Sent" : "Not sent"}
            {pending.status === "failed" && <button type="button" onClick={() => void sendMessage(pending.body, pending.kind ?? "text")} className="inline-flex items-center gap-1 text-[#d7bd83] underline underline-offset-2"><RotateCcw size={11}/> Retry</button>}
          </span>
        </div>}
      </> : <p className="text-xs text-[#929b91]">{emptyMessage}</p>}
    </div>
    {sendError && <p role="alert" className="text-[11px] text-rose-300">{sendError}</p>}
    <div className="flex min-w-0 flex-col gap-2">
      <div role="group" aria-label="Emoji reactions" className="flex min-w-0 items-center gap-1.5 overflow-x-auto pb-1">
        {QUICK_EMOJIS.map(emoji => (
          <button key={emoji} type="button" aria-label={`Send emoji ${emoji}`} title={`Send ${emoji}`} disabled={busy || sending}
            onClick={() => void sendMessage(emoji, "reaction")}
            className="h-8 w-8 shrink-0 rounded-lg border border-white/10 bg-white/[.04] text-sm disabled:opacity-40">{emoji}</button>
        ))}
      </div>
      <div role="group" aria-label="Preset messages" className="flex min-w-0 items-center gap-1.5 overflow-x-auto pb-1">
        {QUICK_MESSAGES.map(message => (
          <button key={message} type="button" aria-label={`Send quick message ${message}`} disabled={busy || sending}
            onClick={() => void sendMessage(message)}
            className="shrink-0 rounded-full border border-[#c9a96e]/25 bg-[#c9a96e]/[.06] px-3 py-2 text-xs text-[#d8c69d] disabled:opacity-40">{message}</button>
        ))}
      </div>
    </div>
    <form onSubmit={submit} className="flex items-center gap-2">
      <input
        aria-label="Table chat message"
        autoComplete="off"
        maxLength={maxLength}
        disabled={busy || sending}
        value={draft}
        onChange={event => onDraftChange(event.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-base text-[#f1eee6] outline-none focus:border-[#c9a96e]/60"
      />
      <button type="submit" disabled={busy || sending || !draft.trim()} aria-label="Send chat message" className="rounded-xl border border-[#c9a96e]/40 bg-[#c9a96e]/10 p-3 text-[#d7bd83] disabled:opacity-40">
        <Send size={16}/>
      </button>
    </form>
  </div>;
}
