"use client";

import { useState, useTransition } from "react";
import { saveBudget } from "@/lib/actions/marketing";

// F109: set or change the firm's monthly ad budget (shown in the Overview budget ring).
export default function BudgetForm({ current }: { current: number | null }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="text-[12px] text-faint underline hover:text-ink">{current ? "Change budget" : "Set a monthly budget"}</button>;
  }
  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        const v = String(new FormData(e.currentTarget).get("budget") ?? "");
        start(async () => {
          const r = await saveBudget(v);
          if (!r.ok) setError(r.error); else { setError(null); setOpen(false); }
        });
      }}
    >
      <span className="flex items-center gap-2">
        <input name="budget" aria-label="Monthly ad budget in dollars" autoFocus inputMode="decimal" defaultValue={current ? String(current / 100) : ""}
          className="h-7 w-[110px] rounded-[6px] border border-input bg-panel px-2 text-right font-mono text-[12px] text-ink outline-none focus:border-primary" />
        <button type="submit" disabled={pending} className="h-7 rounded-[6px] bg-ink px-2 text-[12px] font-medium text-panel">{pending ? "Saving…" : "Save"}</button>
        <button type="button" onClick={() => { setOpen(false); setError(null); }} className="text-[12px] text-muted">Cancel</button>
      </span>
      {error && <span role="alert" className="text-[11px] text-danger">{error}</span>}
    </form>
  );
}
