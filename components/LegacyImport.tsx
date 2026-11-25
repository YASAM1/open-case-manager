"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { importLegacyCsv, previewLegacyCsv } from "@/lib/actions/legacy-import";
import type { ImportResult, LegacyRow } from "@/lib/legacy-import";

const MAX_BYTES = 200_000;
const TEMPLATE = "File #,Opened,Client + Opp Party,Type,Status,Atty,Phone,Incident Dt,Source,Fee,Notes\n1001,03/14/2026,\"Rivera, Ana v. Coastline Freight LLC\",PI - auto,treating,MMB,(555) 010-2231,2025-12-02,Google,33% contingency,MRI scheduled\n";
const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const name = (n: { first: string; last: string } | null) => (n ? [n.first, n.last].filter(Boolean).join(" ") : "—");
const CASE = { pi: "Personal Injury", family: "Family Law" } as const;

// Same rule as the server (lib/legacy-import.ts blockers): what still stops a row, given the skipped rows.
function blockersFor(r: LegacyRow, skipped: Set<number>) {
  const out = [...r.errors];
  const dups = r.dupLines.filter((l) => !skipped.has(l));
  if (dups.length) out.push(`file #${r.fileNo} is also on row ${dups.join(", ")}; skip all but one`);
  if (r.imported) out.push(`file #${r.fileNo} was already imported as ${r.imported}`);
  return out;
}

// F130: upload the old tracker's CSV → preview that fixes and flags each row → skip or approve → import.
export default function LegacyImport() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [rows, setRows] = useState<LegacyRow[]>([]);
  const [skip, setSkip] = useState<number[]>([]);
  const [approve, setApprove] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Extract<ImportResult, { ok: true }> | null>(null);
  const [pending, start] = useTransition();

  const pick = (f: File | undefined) => {
    if (!f) return;
    setResult(null); setSkip([]); setApprove([]); setError(null);
    if (f.size > MAX_BYTES) { setError("That file is larger than 200 KB."); return; }
    if (!/\.csv$/i.test(f.name)) { setError("Choose a .csv file."); return; }
    start(async () => {
      const text = await f.text();
      const v = await previewLegacyCsv(text);
      setFile({ name: f.name, text }); setRows(v.rows); setError(v.error);
    });
  };

  const skipped = new Set(skip);
  const live = rows.filter((r) => !skipped.has(r.line));
  const blocked = live.filter((r) => blockersFor(r, skipped).length);
  const undecided = live.filter((r) => !blockersFor(r, skipped).length && r.conflicts.length && !approve.includes(r.line));
  const ready = live.filter((r) => !blockersFor(r, skipped).length && (!r.conflicts.length || approve.includes(r.line)));
  const toggle = (set: React.Dispatch<React.SetStateAction<number[]>>, line: number) => set((list) => (list.includes(line) ? list.filter((l) => l !== line) : [...list, line]));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <input ref={input} type="file" accept=".csv,text/csv" aria-label="Legacy tracker CSV file" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" onClick={() => input.current?.click()} className="flex h-8 items-center gap-2 rounded-[8px] bg-ink px-3 text-[13px] font-medium text-panel disabled:opacity-50" disabled={pending}>
          <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M7 9.5V2.5M4 5l3-3 3 3M2.5 11.5h9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {pending && !file ? "Reading…" : file ? "Upload another CSV" : "Upload tracker CSV"}
        </button>
        {file && <span className="font-mono text-[12px] text-muted" data-import-file>{file.name}</span>}
        <span className="grow" />
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`} download="legacy-tracker-template.csv" className="text-[12px] text-faint underline">Download template</a>
      </div>

      {error && <p role="alert" className="rounded-[10px] bg-[#FDF1EC] px-[14px] py-3 text-[13px] leading-[18px] text-danger">{error}</p>}

      {result && (
        <section aria-label="Import result" role="status" className="flex flex-col gap-3 rounded-[12px] border border-line bg-card-soft p-[18px]">
          <h2 className="text-[14px] font-semibold leading-[18px] text-ink">{(() => { const m = result.created.filter((c) => c.kind === "matter").length, l = result.created.length - m; return `Imported ${m} ${m === 1 ? "matter" : "matters"} and ${l} ${l === 1 ? "lead" : "leads"} · ${result.skipped} skipped`; })()}</h2>
          <ul className="flex flex-col gap-1">
            {result.created.map((c) => (
              <li key={c.id} className="flex items-center gap-3 text-[13px]">
                <span className="w-[52px] shrink-0 text-[12px] text-muted">{c.kind === "matter" ? "Matter" : "Lead"}</span>
                <Link href={c.href} className="text-ink hover:underline" data-imported={c.kind}>{c.label}</Link>
              </li>
            ))}
          </ul>
          <p className="text-[12px] leading-4 text-muted">Each matter has its legacy notes as a note and a recorded conflict check. The import is in the audit log.</p>
        </section>
      )}

      {file && !error && rows.length > 0 && (
        <section aria-label="Import preview" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <h2 className="mr-2 text-[15px] font-semibold leading-[18px] text-ink">Preview</h2>
            <span className="rounded-full bg-primary-soft px-[9px] py-[3px] text-[12px] text-primary" data-count="ready">{ready.length} ready</span>
            <span className="rounded-full bg-note px-[9px] py-[3px] text-[12px] text-warn" data-count="review">{undecided.length} need a decision</span>
            <span className="rounded-full bg-[#FDF1EC] px-[9px] py-[3px] text-[12px] text-danger" data-count="blocked">{blocked.length} to fix or skip</span>
            <span className="rounded-full bg-ground px-[9px] py-[3px] text-[12px] text-muted">{skip.length} skipped</span>
          </div>
          <p className="text-[12px] leading-[18px] text-muted">Dates are read as US month/day. Rows at the first stage with no attorney become leads; the rest become matters at the matching stage. Every name is run through the conflict search.</p>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] border-collapse">
              <thead>
                <tr>
                  <th className={`${th} w-[44px]`}>Row</th>
                  <th className={`${th} w-[64px]`}>File #</th>
                  <th className={`${th} w-[76px]`}>Becomes</th>
                  <th className={th}>Client · opposing party</th>
                  <th className={`${th} w-[200px]`}>Practice · stage</th>
                  <th className={`${th} w-[104px]`}>Opened</th>
                  <th className={`${th} w-[128px]`}>Phone</th>
                  <th className={`${th} w-[130px]`}>Attorney</th>
                  <th className={`${th} w-[190px] pr-0 text-right`}><span className="sr-only">Decision</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const isSkipped = skipped.has(r.line);
                  const b = blockersFor(r, skipped);
                  const approved = approve.includes(r.line);
                  const state = isSkipped ? "skipped" : b.length ? "blocked" : r.conflicts.length && !approved ? "review" : "ready";
                  const tint = state === "blocked" ? "bg-[#FDF1EC]" : state === "review" ? "bg-note" : "";
                  return (
                    <tr key={r.line} data-legacy-row={r.line} data-state={state} className={`border-b border-line-soft align-top ${tint} ${isSkipped ? "opacity-50" : ""}`}>
                      <td className="py-[10px] pl-2 pr-4 font-mono text-[12px] text-faint">{r.line}</td>
                      <td className="py-[10px] pr-4 font-mono text-[12px] text-ink">{r.fileNo || "—"}</td>
                      <td className="py-[10px] pr-4 text-[13px] text-ink">{r.kind === "lead" ? "Lead" : r.kind === "matter" ? "Matter" : "—"}</td>
                      <td className="py-[10px] pr-4">
                        <div className="flex flex-col gap-1">
                          <span className="text-[14px] leading-[18px] text-ink">{name(r.client)}{r.additional ? ` + ${name(r.additional)}` : ""}{r.opposing && <span className="text-muted"> · v. {r.opposing}</span>}</span>
                          {r.fixes.length > 0 && (
                            <ul className="flex flex-col gap-[2px]" aria-label={`Row ${r.line} changes`}>
                              {r.fixes.map((f, i) => <li key={i} className="text-[12px] leading-4 text-muted">↳ {f}</li>)}
                            </ul>
                          )}
                          {!isSkipped && b.map((x, i) => <p key={i} className="text-[12px] leading-4 text-danger" data-blocker>! {x[0].toUpperCase() + x.slice(1)}. Fix the file or skip the row.</p>)}
                          {!isSkipped && r.conflicts.length > 0 && (
                            <div className="flex flex-col gap-[2px] text-[12px] leading-4 text-warn" data-conflicts>
                              <span className="font-medium">Conflict search found {r.conflicts.length} {r.conflicts.length === 1 ? "match" : "matches"} (possible conflict or duplicate):</span>
                              {r.conflicts.map((h, i) => <span key={i}>{h.name} · {h.role} · {h.record}</span>)}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-[10px] pr-4 text-[13px] text-ink">{r.caseType ? CASE[r.caseType] : "—"}{r.stage && <span className="text-muted"> · {r.stage}</span>}</td>
                      <td className="py-[10px] pr-4 font-mono text-[12px] text-ink">{r.opened ?? "—"}</td>
                      <td className="py-[10px] pr-4 font-mono text-[12px] text-ink">{r.phone ?? "—"}</td>
                      <td className="py-[10px] pr-4 text-[13px] text-ink">{r.attorney?.name ?? "—"}</td>
                      <td className="py-[10px] pr-2 text-right">
                        <div className="flex flex-col items-end gap-[6px]">
                          <span className={`text-[12px] font-medium ${state === "ready" ? "text-primary" : state === "review" ? "text-warn" : state === "blocked" ? "text-danger" : "text-faint"}`}>
                            {state === "ready" ? (approved ? "✓ Approved" : "✓ Ready") : state === "review" ? "? Decide" : state === "blocked" ? "! Fix or skip" : "Skipped"}
                          </span>
                          <div className="flex gap-[6px]">
                            {!isSkipped && r.conflicts.length > 0 && !b.length && (
                              <button type="button" onClick={() => toggle(setApprove, r.line)} className="flex h-7 items-center whitespace-nowrap rounded-[7px] border border-input bg-panel px-[10px] text-[12px] text-ink" aria-pressed={approved}>
                                {approved ? "Undo approve" : "Approve"}
                              </button>
                            )}
                            <button type="button" onClick={() => toggle(setSkip, r.line)} className="flex h-7 items-center whitespace-nowrap rounded-[7px] border border-input bg-panel px-[10px] text-[12px] text-ink">
                              {isSkipped ? "Undo skip" : "Skip"}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <button
              type="button"
              disabled={pending || blocked.length > 0 || undecided.length > 0 || ready.length === 0}
              onClick={() => start(async () => {
                const r = await importLegacyCsv(file.text, file.name, skip, approve);
                if (!r.ok) { setError(r.error); return; }
                setResult(r); setFile(null); setRows([]); setSkip([]); setApprove([]);
              })}
              className="flex h-8 items-center rounded-[8px] bg-ink px-3 text-[13px] font-medium text-panel disabled:opacity-50"
            >
              {pending ? "Importing…" : `Import ${ready.length} ${ready.length === 1 ? "row" : "rows"}`}
            </button>
            <span className="text-[12px] leading-4 text-muted">
              {blocked.length ? `${blocked.length} ${blocked.length === 1 ? "row needs" : "rows need"} fixing in the file, or skipping. ` : ""}
              {undecided.length ? `${undecided.length} ${undecided.length === 1 ? "row has" : "rows have"} conflict-search matches: approve or skip. ` : ""}
              {!blocked.length && !undecided.length ? "Matches you approve are recorded on each matter's conflict check as approved by you." : ""}
            </span>
          </div>
        </section>
      )}
    </div>
  );
}
