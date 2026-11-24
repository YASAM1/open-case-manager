"use client";

import { useState, useTransition } from "react";
import { saveSpend } from "@/lib/actions/marketing";

const fmt = (c: number | null) => (c === null ? "—" : (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));

// F089: a current-month spend cell. Click to edit; Enter or leaving the field saves; Esc cancels.
export default function SpendCell({ month, channel, cents, canEdit }: { month: string; channel: string; cents: number | null; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!canEdit) return <span className="font-mono text-[13px] text-ink">{fmt(cents)}</span>;
  if (!editing) {
    return (
      <button type="button" onClick={() => setEditing(true)} aria-label={`Edit ${channel} spend for ${month}`} data-spend-cell={channel}
        className="flex h-[30px] items-center rounded-[6px] border border-line bg-panel px-2 font-mono text-[13px] text-ink hover:border-input">
        {pending ? "Saving…" : fmt(cents)}
      </button>
    );
  }
  const save = (value: string) => start(async () => {
    const r = await saveSpend(month, channel, value === "" ? "0" : value);
    if (!r.ok) { setError(r.error); return; }
    setError(null); setEditing(false);
  });
  return (
    <span className="flex flex-col items-end gap-1">
      <input
        autoFocus
        aria-label={`${channel} spend for ${month} in dollars`}
        defaultValue={cents === null ? "" : String(cents / 100)}
        inputMode="decimal"
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(e.currentTarget.value); } if (e.key === "Escape") { setEditing(false); setError(null); } }}
        onBlur={(e) => save(e.currentTarget.value)}
        className={`h-[30px] w-[96px] rounded-[6px] border-[1.5px] bg-panel px-2 text-right font-mono text-[13px] font-semibold text-ink outline-none ${error ? "border-danger" : "border-primary"}`}
      />
      {error && <span role="alert" className="max-w-[220px] text-right text-[11px] leading-[14px] text-danger">{error}</span>}
    </span>
  );
}
