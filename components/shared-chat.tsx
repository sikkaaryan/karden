"use client";

import { FormEvent } from "react";
import { Send } from "lucide-react";

export type SharedChatMessage = {
  id: string;
  userId: string;
  name: string;
  body: string;
  createdAt: string;
  kind?: "text" | "reaction";
};

type SharedChatProps = {
  messages: SharedChatMessage[];
  currentUserId: string;
  draft: string;
  onDraftChange: (value: string) => void;
  onSend: () => void;
  placeholder?: string;
  maxLength?: number;
  emptyMessage?: string;
  busy?: boolean;
};

export function SharedChat({
  messages, currentUserId, draft, onDraftChange, onSend,
  placeholder = "Message everyone at the table…", maxLength = 300,
  emptyMessage = "No messages yet. Say hello!", busy = false,
}: SharedChatProps) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && draft.trim()) onSend();
  }
  return <div className="space-y-3">
    <div aria-live="polite" className="max-h-52 overflow-y-auto space-y-2">
      {messages.length ? messages.map(message => <div key={message.id} className="flex min-w-0 items-start gap-2 text-xs">
        <span className="shrink-0 font-semibold text-[#d7bd83]">{message.userId === currentUserId ? "You" : message.name}</span>
        <span className={message.kind === "reaction" ? "text-lg" : "min-w-0 break-words text-[#d8ddd5]"}>{message.body}</span>
        <time className="ml-auto shrink-0 text-[10px] text-[#929b91]">{new Date(message.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</time>
      </div>) : <p className="text-xs text-[#929b91]">{emptyMessage}</p>}
    </div>
    <form onSubmit={submit} className="flex items-center gap-2">
      <input
        aria-label="Table chat message"
        autoComplete="off"
        maxLength={maxLength}
        value={draft}
        onChange={event => onDraftChange(event.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-base text-[#f1eee6] outline-none focus:border-[#c9a96e]/60"
      />
      <button type="submit" disabled={busy || !draft.trim()} aria-label="Send chat message" className="rounded-xl border border-[#c9a96e]/40 bg-[#c9a96e]/10 p-3 text-[#d7bd83] disabled:opacity-40">
        <Send size={16}/>
      </button>
    </form>
  </div>;
}
