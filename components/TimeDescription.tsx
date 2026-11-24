"use client";

import { useState, useTransition } from "react";
import { setTimeDescription } from "@/lib/actions/time";
import { inputCls } from "./ui";

// Inline description for your own time entry; saves on Enter or when the field loses focus.
export default function TimeDescription({ entryId, initial, autoFocus }: { entryId: string; initial: string; autoFocus?: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const save = (value: string) => {
    if (value.trim() === saved) return;
    start(async () => {
      const r = await setTimeDescription(entryId, value);
      if (!r.ok) setError(r.error); else { setError(null); setSaved(value.trim()); }
    });
  };
  return (
    <div className="flex min-w-0 grow flex-col gap-[2px]">
      <input
        aria-label="Time entry description"
        defaultValue={initial}
        autoFocus={autoFocus}
        maxLength={500}
        placeholder="What was this time for?"
        onBlur={(e) => save(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(e.currentTarget.value); e.currentTarget.blur(); } }}
        className={`${inputCls} h-8 bg-panel ${error ? "border-danger" : ""}`}
      />
      {error && <span role="alert" className="text-[12px] text-danger">{error}</span>}
      {pending && <span className="text-[11px] text-muted">Saving…</span>}
    </div>
  );
}
