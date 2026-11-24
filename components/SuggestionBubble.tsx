"use client";

import { useState, useTransition } from "react";
import { runSuggestedAction } from "@/lib/actions/chat";

// F081: a suggested action; clicking runs it in a new chat and shows the work log.
export default function SuggestionBubble({ id, tag, title, reason, tone, action }: { id: string; tag: string; title: string; reason: string; tone: "warn" | "danger" | "muted"; action: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <button
      type="button"
      data-suggestion={action}
      disabled={pending}
      onClick={() => start(async () => { const r = await runSuggestedAction(id); if (r && "error" in r) setError(r.error); })}
      className="flex grow basis-0 flex-col items-start gap-2 rounded-[12px] border border-line bg-panel p-[14px] text-left hover:border-input hover:shadow-[0_1px_2px_#1A1A190A] disabled:cursor-wait"
    >
      <span className="flex items-center gap-[7px]">
        <span className="size-[6px] shrink-0 rounded-full" style={{ backgroundColor: tone === "warn" ? "#B7791F" : tone === "danger" ? "#C2410C" : "#6F6E69" }} aria-hidden />
        <span className="text-[11px] font-semibold uppercase leading-[14px] tracking-[0.04em] text-faint">{tag}</span>
      </span>
      <span className="text-[14px] font-medium leading-5 text-ink">{title}</span>
      <span className={`text-[12px] leading-[17px] ${error && !pending ? "font-medium text-danger" : "text-muted"}`} aria-live="polite">{pending ? "Working… reading the file" : error ?? reason}</span>
    </button>
  );
}
