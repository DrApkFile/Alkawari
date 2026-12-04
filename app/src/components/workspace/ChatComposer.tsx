"use client";

import { ArrowUpRight } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { MAX_SENTENCE_CHARS } from "../../lib/planApi.ts";

interface Props {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSend: () => void;
  readonly planning: boolean;
  readonly big: boolean;
}

export function ChatComposer({ value, onChange, onSend, planning, big }: Props) {
  const [composing, setComposing] = useState(false);
  const canSend = value.trim().length > 0 && !planning;

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || composing) return;
    event.preventDefault();
    if (canSend) onSend();
  }

  return (
    <div className={`flex items-end gap-2 w-full rounded-[1.8rem] bg-white/70 backdrop-blur-xl border border-white/70 shadow-[0_8px_30px_rgba(30,50,90,0.08)] pl-5 pr-2 py-2 focus-within:ring-2 focus-within:ring-[rgba(30,50,90,0.3)]`}>
      <label htmlFor="sentence" className="sr-only">Your promise, in one sentence</label>
      <textarea
        id="sentence"
        value={value}
        maxLength={MAX_SENTENCE_CHARS}
        rows={big ? 3 : 1}
        placeholder="When I get USDC on Base, send 10% to my savings"
        onChange={(event) => { onChange(event.target.value); }}
        onKeyDown={onKeyDown}
        onCompositionStart={() => { setComposing(true); }}
        onCompositionEnd={() => { setComposing(false); }}
        className={`flex-1 min-w-0 resize-none bg-transparent outline-none py-2 text-[rgba(30,50,90,0.95)] placeholder:text-[rgba(30,50,90,0.4)] ${big ? "text-base md:text-lg max-h-48" : "text-[15px] max-h-36"}`}
      />
      <button
        type="button"
        aria-label={planning ? "Planning…" : "Plan it"}
        title="Plan it (Enter). Shift+Enter adds a new line."
        disabled={!canSend}
        onClick={onSend}
        className="shrink-0 w-11 h-11 rounded-full flex items-center justify-center bg-[rgba(30,50,90,0.85)] text-white enabled:hover:bg-[rgba(30,50,90,1)] transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ArrowUpRight className={`w-5 h-5 ${planning ? "animate-pulse" : ""}`} aria-hidden />
      </button>
    </div>
  );
}
