import type { CheckRow } from "@/lib/conflict-checks";
import { formatDateTime } from "@/lib/format";

const BADGE = {
  cleared: { label: "Cleared", bg: "#E6EFEB", fg: "#1E5B47" },
  potential: { label: "Potential conflict", bg: "#FBF3DF", fg: "#B7791F" },
} as const;

// The recorded check: names searched, who, when, decision, note, matches, approval (F035/F036).
export default function ConflictRecord({ c }: { c: CheckRow }) {
  const b = BADGE[c.decision];
  return (
    <div className="flex flex-col gap-2 text-[13px] leading-[19px] text-body" data-conflict-check={c.id} data-decision={c.decision}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full px-2 py-[2px] text-[11px] font-semibold leading-[14px]" style={{ backgroundColor: b.bg, color: b.fg }}>{b.label}</span>
        {c.decision === "potential" && (
          <span className={`text-[12px] font-medium ${c.approvedAt ? "text-primary" : "text-warn"}`}>{c.approvedAt ? "Approved" : "Waiting for attorney approval"}</span>
        )}
      </div>
      <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted">Names searched</dt><dd className="text-ink">{c.namesList.join(", ")}</dd>
        <dt className="text-muted">Run by</dt><dd className="text-ink">{c.runByName} · {formatDateTime(c.createdAt)}</dd>
        <dt className="text-muted">Matches</dt>
        <dd className="text-ink">
          {c.hitCount === 0 ? "None" : `${c.hitCount}`}
          {c.hitsList.length > 0 && (
            <ul className="mt-1 flex flex-col gap-[2px] text-[12px] text-body">
              {c.hitsList.map((h, i) => <li key={i}>{h.name} · {h.role} · {h.record}</li>)}
            </ul>
          )}
        </dd>
        {c.note && (<><dt className="text-muted">Note</dt><dd className="text-ink">{c.note}</dd></>)}
        {c.approvedAt && (
          <><dt className="text-muted">Approved by</dt><dd className="text-ink">{c.approvedByName} · {formatDateTime(c.approvedAt)}{c.approvalNote ? ` · “${c.approvalNote}”` : ""}</dd></>
        )}
      </dl>
    </div>
  );
}
