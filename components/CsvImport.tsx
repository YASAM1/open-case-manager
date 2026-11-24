"use client";

import { useRef, useState, useTransition } from "react";
import { importSpendCsv, previewSpendCsv } from "@/lib/actions/marketing";
import { CSV_TEMPLATE, MAX_CSV_BYTES, type CsvRow } from "@/lib/csv-spend";

// F090: Upload CSV → preview with ✓ / ! per row → skip bad rows (or fix the file and upload again) → import.
export default function CsvImport() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [rows, setRows] = useState<CsvRow[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [skip, setSkip] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const pick = (f: File | undefined) => {
    if (!f) return;
    setDone(null); setSkip([]);
    if (f.size > MAX_CSV_BYTES) { setError("That file is larger than 200 KB."); return; }
    if (!/\.csv$/i.test(f.name)) { setError("Choose a .csv file."); return; }
    start(async () => {
      const text = await f.text();
      const v = await previewSpendCsv(text);
      setFile({ name: f.name, text }); setRows(v.rows); setColumns(v.columns); setError(v.error);
    });
  };
  const bad = rows.filter((r) => r.error && !skip.includes(r.line));
  const good = rows.filter((r) => !r.error && !skip.includes(r.line));

  return (
    <>
      <input ref={input} type="file" accept=".csv,text/csv" aria-label="Ad spend CSV file" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      <button type="button" onClick={() => input.current?.click()} className="flex h-8 items-center gap-2 rounded-[8px] border border-input px-3 text-[13px] font-medium text-ink">
        <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M7 9.5V2.5M4 5l3-3 3 3M2.5 11.5h9" stroke="#1A1A19" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {pending && !file ? "Reading…" : "Upload CSV"}
      </button>
      {(file || error || done) && (
        <section aria-label="Import preview" className="fixed bottom-6 right-6 z-20 flex w-[440px] max-w-[calc(100vw-32px)] flex-col gap-3 rounded-[12px] border border-line bg-card-soft p-[18px] shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D]">
          <div className="flex items-center gap-2">
            <h2 className="grow text-[14px] font-semibold leading-[18px] text-ink">Import preview</h2>
            {file && <span className="font-mono text-[12px] text-muted">{file.name}</span>}
            <button type="button" aria-label="Close preview" onClick={() => { setFile(null); setRows([]); setError(null); setDone(null); }} className="text-[13px] text-muted hover:text-ink">✕</button>
          </div>
          {done && <p role="status" className="text-[13px] text-primary">{done}</p>}
          {error && <p role="alert" className="text-[12px] leading-[18px] text-danger">{error}</p>}
          {file && !error && (
            <>
              <p className="text-[12px] leading-4 text-muted">Columns found: {columns.join(" · ")}</p>
              <ul className="flex max-h-[240px] flex-col overflow-y-auto rounded-[8px] border border-line bg-panel">
                {rows.map((r) => {
                  const skipped = skip.includes(r.line);
                  return (
                    <li key={r.line} data-csv-row={r.error ? "error" : "ok"} className={`flex min-h-[34px] items-center border-b border-line-soft px-3 last:border-0 ${r.error && !skipped ? "bg-[#FDF1EC]" : ""} ${skipped ? "opacity-50" : ""}`}>
                      <span className="w-5 shrink-0 font-mono text-[11px] text-faint">{r.line}</span>
                      <span className="grow font-mono text-[12px] text-ink">{r.month || "—"} · {r.canonical ?? r.channel ?? "—"}</span>
                      <span className={`font-mono text-[12px] ${r.cents === null ? "text-danger" : "text-ink"}`}>{r.cents === null ? r.amount || "—" : (r.cents / 100).toLocaleString("en-US")}</span>
                      <span className={`w-6 shrink-0 text-right text-[12px] ${skipped ? "text-faint" : r.error ? "text-danger" : "text-primary"}`}>{skipped ? "–" : r.error ? "!" : "✓"}</span>
                    </li>
                  );
                })}
              </ul>
              {bad.map((r) => <p key={r.line} className="text-[12px] leading-[18px] text-danger">Row {r.line}: {r.error}. Fix the file{r.error?.includes("isn't a channel") ? ", add the channel in Settings → Referral sources," : ""} or skip the row.</p>)}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={pending || bad.length > 0 || good.length === 0}
                  onClick={() => start(async () => {
                    const r = await importSpendCsv(file.text, file.name, skip);
                    if (!r.ok) { setError(r.error); return; }
                    setDone(`Imported ${r.imported} ${r.imported === 1 ? "row" : "rows"}. The dashboard is updated.`); setFile(null); setRows([]);
                  })}
                  className="flex h-8 items-center rounded-[8px] bg-ink px-3 text-[13px] font-medium text-panel disabled:opacity-50"
                >
                  {pending ? "Importing…" : `Import ${good.length} ${good.length === 1 ? "row" : "rows"}`}
                </button>
                {bad.map((r) => (
                  <button key={r.line} type="button" onClick={() => setSkip((s) => [...s, r.line])} className="flex h-8 items-center rounded-[8px] border border-input px-3 text-[13px] text-ink">Skip row {r.line}</button>
                ))}
                <span className="grow" />
                <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(CSV_TEMPLATE)}`} download="ad-spend-template.csv" className="text-[12px] text-faint underline">Download template</a>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}
