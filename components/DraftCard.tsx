import Link from "next/link";
import type { ReactNode } from "react";
import type { DraftRow } from "@/lib/ai/drafts";

const STATUS: Record<DraftRow["status"], { label: string; bg: string; fg: string }> = {
  drafting: { label: "Drafting…", bg: "#F3F3F1", fg: "#6F6E69" },
  needs_review: { label: "Needs review", bg: "#FBF3DF", fg: "#B7791F" }, // Paper v2 "Needs your approval" badge
  approved: { label: "Approved", bg: "#E6EFEB", fg: "#1E5B47" },
  rejected: { label: "Rejected", bg: "#F3F3F1", fg: "#6F6E69" },
  skipped: { label: "Skipped", bg: "#F3F3F1", fg: "#6F6E69" },
  failed: { label: "Failed", bg: "#FDF1EC", fg: "#C2410C" },
};

const Check = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden className="shrink-0">
    <path d="M2.5 6.2l2.2 2.2 4.8-5" stroke="#1E5B47" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// Paper v2 "Work log" + "Draft card" (Home · Chat, action running).
export default function DraftCard({ d, footer }: { d: DraftRow; footer?: ReactNode }) {
  const s = STATUS[d.status];
  return (
    <article aria-label={`${d.title} for ${d.matterName}`} data-draft={d.id} data-status={d.status} className="flex max-w-[720px] flex-col gap-3">
      {d.inputsList.length > 0 && (
        <div className="flex flex-col gap-2" aria-label="Inputs used">
          <span className="text-[13px] leading-4 text-muted">Used {d.inputsList.length} inputs{d.model ? ` · ${d.model}` : ""}</span>
          <ul className="flex flex-col gap-[6px] border-l border-line py-[2px] pl-[14px]">
            {d.inputsList.map((i) => (
              <li key={i} className="flex items-center gap-2 text-[13px] leading-4 text-body"><Check />{i}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col overflow-clip rounded-[12px] border border-line bg-panel">
        <header className="flex h-11 shrink-0 items-center gap-[10px] border-b border-line bg-card-soft px-4">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0">
            <rect x="3" y="2.5" width="10" height="11" rx="2" stroke="#3A3A38" strokeWidth="1.4" />
            <path d="M5.5 6h5M5.5 9h3" stroke="#3A3A38" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <h2 className="min-w-0 grow truncate text-[13px] font-semibold leading-4 text-ink">
            {d.title} · <Link href={`/matters/${d.matterId}`} className="font-normal text-muted hover:text-ink hover:underline">{d.matterNumber} {d.matterName}</Link>
          </h2>
          {d.kind === "demand_outline" && d.parsed && (
            // Formatted letter downloads (PDF / Word), signed-in + audit-logged.
            <span className="flex shrink-0 items-center gap-1" aria-label="Download letter">
              <Link href={`/review/${d.id}`} className="inline-flex h-6 items-center rounded-[6px] border border-input bg-panel px-2 text-[12px] font-medium leading-4 text-ink hover:bg-ground">Preview</Link>
              <a href={`/api/drafts/${d.id}/letter?format=pdf`} className="inline-flex h-6 items-center rounded-[6px] border border-input bg-panel px-2 text-[12px] font-medium leading-4 text-ink hover:bg-ground">PDF</a>
              <a href={`/api/drafts/${d.id}/letter?format=docx`} className="inline-flex h-6 items-center rounded-[6px] border border-input bg-panel px-2 text-[12px] font-medium leading-4 text-ink hover:bg-ground">Word</a>
            </span>
          )}
          <span className="shrink-0 rounded-full px-2 py-[2px] text-[11px] font-semibold leading-[14px]" style={{ backgroundColor: s.bg, color: s.fg }}>{s.label}</span>
        </header>

        <div className="flex flex-col gap-[10px] px-[18px] py-4">
          {d.parsed ? (
            <>
              {d.parsed.sections.map((sec, i) => (
                <div key={i} className="flex gap-3">
                  <span className="w-5 shrink-0 font-mono text-[12px] leading-4 text-faint">{String(i + 1).padStart(2, "0")}</span>
                  <p className="text-[14px] leading-[21px] text-ink"><span className="font-semibold">{sec.heading}</span> · {sec.detail}</p>
                </div>
              ))}
              {d.parsed.checks.length > 0 && (
                <div className="mt-1 flex flex-col gap-1 rounded-[8px] bg-note px-3 py-2">
                  <span className="text-[12px] font-semibold leading-4 text-warn">Confirm before using</span>
                  {d.parsed.checks.map((c, i) => <span key={i} className="text-[13px] leading-[19px] text-ink">· {c}</span>)}
                </div>
              )}
            </>
          ) : (
            <p className="text-[13px] leading-[19px] text-muted">{d.status === "drafting" ? "The AI is drafting this now. Refresh in a moment." : d.error ?? "No draft content."}</p>
          )}
        </div>

        {!footer && (d.status === "approved" || d.status === "rejected") && (
          <footer className="flex items-center gap-2 border-t border-line px-4 py-3 text-[12px] leading-4 text-muted">
            {d.status === "approved" ? "Approved" : "Rejected"} by {d.reviewerName ?? "someone"}
            {d.reviewedAt ? ` · ${d.reviewedAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : ""}
            {d.reviewNote ? ` · “${d.reviewNote}”` : ""}
          </footer>
        )}
        {footer && <footer className="flex items-center gap-2 border-t border-line px-4 py-3">{footer}</footer>}
      </div>
    </article>
  );
}
