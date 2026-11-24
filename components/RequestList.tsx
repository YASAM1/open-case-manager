import { formatDateTime } from "@/lib/format";
import { RequestStatusPill } from "./StatusPill";

type Row = { req: { id: string; status: "sent" | "opened" | "started" | "completed"; createdAt: Date; openedAt: Date | null; startedAt: Date | null; completedAt: Date | null }; formTitle: string; by: string };

// F068: a record's form requests with status and when each step happened.
export default function RequestList({ rows, empty }: { rows: Row[]; empty: string }) {
  if (!rows.length) return <p className="border-t border-line pt-3 text-[13px] text-faint">{empty}</p>;
  return (
    <ul className="border-t border-line">
      {rows.map(({ req, formTitle, by }) => {
        const when = req.status === "completed" ? req.completedAt : req.status === "started" ? req.startedAt : req.status === "opened" ? req.openedAt : req.createdAt;
        return (
          <li key={req.id} data-request={req.id} className="flex min-h-11 items-center gap-3 border-b border-line-soft py-2">
            <span className="min-w-0 grow truncate text-[14px] leading-[18px] text-ink">{formTitle}</span>
            <RequestStatusPill status={req.status} />
            <span className="w-[160px] shrink-0 text-right font-mono text-[12px] text-muted" data-request-time>{when ? formatDateTime(when) : ""}</span>
            <span className="w-[150px] shrink-0 truncate text-right text-[12px] text-faint">Link by {by}</span>
          </li>
        );
      })}
    </ul>
  );
}
