"use client";

import { FormEvent, useEffect, useState } from "react";
import { Send, RotateCcw } from "lucide-react";

export type SharedChatMessage = {
  id: string;
  userId: string;
  name: string;
  body: string;
  createdAt: string;
  kind?: "text" | "reaction";
};

type PendingMessage = SharedChatMessage & {
  status: "sending" | "sent" | "failed";
  baselineMessageIds: string[];
};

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
  draft: string;
  onDraftChange: (value: string) => void;
  onSend: (message: string) => Promise<void> | void;
  placeholder?: string;
  maxLength?: number;
  emptyMessage?: string;
  busy?: boolean;
};

export function SharedChat({
  messages, currentUserId, currentUserName = "You", draft, onDraftChange, onSend,
  placeholder = "Message everyone at the table…", maxLength = 300,
  emptyMessage = "No messages yet. Say hello!", busy = false,
}: SharedChatProps) {
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [pending, setPending] = useState<PendingMessage | null>(null);

  useEffect(() => {
    if (isPendingDelivered(pending, messages)) {
      setPending(null);
      // A late realtime/snapshot echo is authoritative even if the original RPC timed out.
      setSendError("");
    }
  }, [messages, pending]);

  async function sendMessage(body: string) {
    const message = body.trim();
    if (!message || sending || busy) return;
    const startedAt = Date.now();
    setSending(true);
    setSendError("");
    setPending({
      id: `pending-${startedAt}`,
      userId: currentUserId,
      name: currentUserName,
      body: message,
      createdAt: new Date(startedAt).toISOString(),
      status: "sending",
      baselineMessageIds: messages.map(message => message.id),
    });
    try {
      await onSend(message);
      setPending(current => current ? { ...current, status: "sent" } : current);
      if (draft.trim() === message) onDraftChange("");
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Could not send message. Please try again.";
      setSendError(detail);
      setPending(current => current ? { ...current, status: "failed" } : current);
    } finally {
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
          <span className="shrink-0 font-semibold text-[#d7bd83]">{message.userId === currentUserId ? "You" : message.name}</span>
          <span className={message.kind === "reaction" ? "text-lg" : "min-w-0 break-words text-[#d8ddd5]"}>{message.body}</span>
          <time className="ml-auto shrink-0 text-[10px] text-[#929b91]">{new Date(message.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</time>
        </div>)}
        {pending && !pendingAlreadyDelivered && <div key={pending.id} className="flex min-w-0 items-start gap-2 text-xs" aria-label={pending.status === "failed" ? "Message failed to send" : pending.status === "sent" ? "Message sent" : "Message sending"}>
          <span className="shrink-0 font-semibold text-[#d7bd83]">You</span>
          <span className="min-w-0 break-words text-[#d8ddd5]">{pending.body}</span>
          <span className="ml-auto flex shrink-0 items-center gap-1 text-[10px] text-[#929b91]">
            {pending.status === "sending" ? "Sending…" : pending.status === "sent" ? "Sent" : "Not sent"}
            {pending.status === "failed" && <button type="button" onClick={() => void sendMessage(pending.body)} className="inline-flex items-center gap-1 text-[#d7bd83] underline underline-offset-2"><RotateCcw size={11}/> Retry</button>}
          </span>
        </div>}
      </> : <p className="text-xs text-[#929b91]">{emptyMessage}</p>}
    </div>
    {sendError && <p role="alert" className="text-[11px] text-rose-300">{sendError}</p>}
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
