"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveMetricChoice } from "@/lib/actions/marketing";

type Option = { key: string; label: string; hint?: string; display: string };

// F110: Paper "Metrics button" + "Metrics popover". Pick up to 5 metrics for the top row; saved per person.
export default function MetricsPicker({ options, chosen, max, defaults }: { options: Option[]; chosen: string[]; max: number; defaults: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sel, setSelState] = useState(chosen);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setSelState(chosen), [chosen]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const save = (next: string[]) => {
    setSelState(next);
    start(async () => {
      const r = await saveMetricChoice(next);
      if (!r.ok) { setError(r.error); setSelState(chosen); return; }
      setError(null);
      router.refresh();
    });
  };
  const toggle = (k: string) => {
    if (sel.includes(k)) { if (sel.length > 1) save(sel.filter((x) => x !== k)); else setError("Keep at least one metric."); }
    else if (sel.length < max) save([...sel, k]);
    else setError(`Up to ${max}. Uncheck one first.`);
  };
  const match = (o: Option) => !q || `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(q.toLowerCase());
  const shown = sel.map((k) => options.find((o) => o.key === k)).filter((o): o is Option => !!o && match(o));
  const more = options.filter((o) => !sel.includes(o.key) && match(o));

  const Row = ({ o, on }: { o: Option; on: boolean }) => (
    <button type="button" role="menuitemcheckbox" aria-checked={on} data-metric-option={o.key} onClick={() => toggle(o.key)}
      className="flex h-8 shrink-0 items-center gap-[10px] rounded-[6px] px-2 text-left hover:bg-ground">
      <span className={`flex size-4 shrink-0 items-center justify-center rounded-[4px] ${on ? "bg-ink" : "border-[1.5px] border-input"}`}>
        {on && <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d="M2 5.2l2 2 4-4.4" fill="none" stroke="var(--color-panel)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      </span>
      <span className={`shrink grow basis-0 truncate text-[13px] leading-4 ${on ? "text-ink" : "text-body"}`}>{o.label}{o.hint && <span className="text-faint"> · {o.hint}</span>}</span>
      <span className="font-mono text-[12px] leading-4 text-faint">{o.display}</span>
    </button>
  );

  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((v) => !v)}
        className="flex h-9 shrink-0 items-center gap-[7px] rounded-[9px] border border-line bg-panel px-3 text-[13px] font-medium text-ink">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
          <path d="M2 4h6M11 4h1M2 10h1M6 10h6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="9.5" cy="4" r="1.6" stroke="currentColor" strokeWidth="1.4" /><circle cx="4.5" cy="10" r="1.6" stroke="currentColor" strokeWidth="1.4" />
        </svg>
        Metrics <span className="font-mono text-[11px] leading-[14px] text-faint">{sel.length}</span>
      </button>
      {open && (
        <div role="menu" aria-label="Choose metrics" className="absolute right-0 top-11 z-30 flex w-[320px] flex-col rounded-[12px] border border-line bg-panel shadow-[0_12px_32px_#1A1A191F,0_2px_6px_#1A1A190F]">
          <label className="flex items-center gap-2 border-b border-line-soft px-[14px] py-3">
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden><circle cx="6" cy="6" r="4.2" stroke="var(--color-faint)" strokeWidth="1.4" /><path d="M9.2 9.2L12 12" stroke="var(--color-faint)" strokeWidth="1.4" strokeLinecap="round" /></svg>
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a metric" aria-label="Find a metric" className="grow bg-transparent text-[13px] text-ink outline-none placeholder:text-faint" />
          </label>
          <div className="flex flex-col px-[6px] pb-[6px] pt-2">
            <span className="px-2 pb-[6px] pt-1 text-[11px] font-semibold uppercase leading-[14px] tracking-[0.04em] text-faint">Shown · {sel.length} of {max}</span>
            {shown.map((o) => <Row key={o.key} o={o} on />)}
          </div>
          <div className="flex max-h-[300px] flex-col overflow-y-auto border-t border-line-soft px-[6px] pb-2 pt-[6px]">
            <span className="px-2 pb-[6px] pt-1 text-[11px] font-semibold uppercase leading-[14px] tracking-[0.04em] text-faint">More metrics</span>
            {more.map((o) => <Row key={o.key} o={o} on={false} />)}
            {!more.length && <span className="px-2 py-2 text-[12px] text-faint">Nothing else matches.</span>}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-line-soft px-[14px] py-[10px]">
            <span role={error ? "alert" : undefined} className={`text-[12px] leading-4 ${error ? "text-danger" : "text-muted"}`}>{error ?? `Pick up to ${max} for the top row`}</span>
            <button type="button" onClick={() => save(defaults)} className="text-[12px] font-medium text-ink underline">Reset</button>
          </div>
        </div>
      )}
    </div>
  );
}
