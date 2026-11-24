"use client";

import { useActionState } from "react";
import { askQuestion } from "@/lib/actions/chat";
import { PlusIcon, SendIcon } from "./icons";

// Home prompt box (Paper "Home · Chat (start)"): asking starts a new chat (F083).
export default function HomeAsk() {
  const [state, action, pending] = useActionState(askQuestion.bind(null, null), {});
  return (
    <form
      action={action}
      aria-label="Ask the assistant"
      className="flex w-[720px] max-w-full flex-col gap-[14px] rounded-[16px] border border-input bg-panel pb-3 pl-[18px] pr-[14px] pt-4 shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D]"
    >
      <textarea
        name="text"
        rows={1}
        disabled={pending}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
        placeholder="Ask about a matter, a client, or the firm…"
        className="resize-none bg-transparent text-[16px] leading-5 text-ink outline-none placeholder:text-faint"
      />
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Attach" className="flex size-7 shrink-0 items-center justify-center rounded-[8px] border border-line"><PlusIcon /></button>
        <button type="button" className="flex h-7 shrink-0 items-center whitespace-nowrap rounded-[8px] border border-line px-[10px] text-[12px] leading-4 text-body">@ Matter</button>
        <div className="grow" />
        <span role={state.error && !pending ? "alert" : undefined} className={`text-[12px] leading-4 ${state.error && !pending ? "font-medium text-danger" : "text-faint"}`} aria-live="polite">
          {pending ? "Working… reading the records" : state.error ?? "Drafts need your approval · nothing is sent"}
        </span>
        <button type="submit" disabled={pending} aria-label="Send" className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-primary disabled:opacity-60"><SendIcon /></button>
      </div>
    </form>
  );
}
