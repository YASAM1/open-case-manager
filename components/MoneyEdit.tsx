"use client";

import { useState, useTransition } from "react";

// Click-to-edit dollar amount (F111 limits and firm cap). `save` is a bound server action.
export default function MoneyEdit({ cents, label, save, prefix = "" }: { cents: number | null; label: string; save: (amount: string) => Promise<{ ok: true } | { ok: false; error: string }>; prefix?: string }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const small = cents !== null && cents < 10_000; // under $100: show cents
  const shown = cents === null ? "no limit" : (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: small ? 2 : 0, maximumFractionDigits: small ? 2 : 0 });
  if (!editing) {
    return (
      <button type="button" onClick={() => setEditing(true)} aria-label={`Edit ${label}`} data-money-edit={label}
        className="rounded-[4px] font-mono underline decoration-dotted underline-offset-2 hover:text-ink">
        {pending ? "Saving…" : `${prefix}${shown}`}
      </button>
    );
  }
  const commit = (value: string) => start(async () => {
    const r = await save(value);
    if (!r.ok) { setError(r.error); return; }
    setError(null); setEditing(false);
  });
  return (
    <span className="relative inline-flex flex-col">
      <input autoFocus aria-label={`${label} in dollars`} inputMode="decimal" defaultValue={cents === null ? "" : String(cents / 100)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(e.currentTarget.value); } if (e.key === "Escape") { setEditing(false); setError(null); } }}
        onBlur={(e) => commit(e.currentTarget.value)}
        className={`h-6 w-[96px] rounded-[5px] border-[1.5px] bg-panel px-1.5 text-right font-mono text-[12px] text-ink outline-none ${error ? "border-danger" : "border-primary"}`} />
      {error && <span role="alert" className="absolute left-0 top-7 z-10 w-[240px] rounded-[6px] border border-line bg-panel p-2 text-[11px] leading-[14px] text-danger shadow-sm">{error}</span>}
    </span>
  );
}
