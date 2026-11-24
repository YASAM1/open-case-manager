import Link from "next/link";
import type { DraftContent } from "@/lib/ai/steps";
import DraftActions from "./DraftActions";

// Paper "Draft card": AI output waits for a person — Approve & save to matter, Edit, Reject (F082).
export default function ChatDraftCard({ draftId, title, status, matterId, content, sourcesCount }: {
  draftId: string; title: string; status: string; matterId: string; content: DraftContent; sourcesCount: number;
}) {
  const badge = status === "needs_review" ? { t: "Needs your approval", c: "bg-note text-warn" } : status === "approved" ? { t: "Approved · saved to matter", c: "bg-primary-soft text-primary" } : status === "rejected" ? { t: "Rejected", c: "bg-ground text-muted" } : { t: status, c: "bg-ground text-muted" };
  return (
    <section aria-label={title} data-chat-draft={status} className="flex w-full flex-col overflow-clip rounded-[12px] border border-line bg-panel">
      <div className="flex h-11 shrink-0 items-center gap-[10px] border-b border-line bg-card-soft px-4">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden><rect x="3" y="2.5" width="10" height="11" rx="2" stroke="#3A3A38" strokeWidth="1.4" /><path d="M5.5 6h5M5.5 9h3" stroke="#3A3A38" strokeWidth="1.4" strokeLinecap="round" /></svg>
        <span className="grow text-[13px] font-semibold leading-4 text-ink">{title.replace(/^Draft /, "").replace(/^./, (x) => x.toUpperCase())} · draft 1</span>
        <span className={`rounded-full px-2 py-[2px] text-[11px] font-semibold leading-[14px] ${badge.c}`}>{badge.t}</span>
      </div>
      <ol className="flex flex-col gap-[10px] px-[18px] py-4">
        {content.sections.map((s, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-5 shrink-0 font-mono text-[12px] leading-4 text-faint">{String(i + 1).padStart(2, "0")}</span>
            <span className="whitespace-pre-wrap text-[14px] leading-[21px] text-ink"><span className="font-semibold">{s.heading}</span> · {s.detail}</span>
          </li>
        ))}
        {content.checks.length > 0 && (
          <li className="flex flex-col gap-1 pl-8 pt-1">
            <span className="text-[12px] font-semibold leading-4 text-warn">Check before using</span>
            <ul className="flex list-disc flex-col gap-[2px] pl-4 text-[12px] leading-[18px] text-body marker:text-warn">
              {content.checks.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </li>
        )}
      </ol>
      <div className="flex items-center gap-2 border-t border-line px-4 py-3">
        {status === "needs_review"
          ? <DraftActions draftId={draftId} content={content} inputsCount={sourcesCount} />
          : <Link href={`/matters/${matterId}?tab=activity`} className="text-[13px] text-primary hover:underline">Open the matter timeline</Link>}
      </div>
    </section>
  );
}
