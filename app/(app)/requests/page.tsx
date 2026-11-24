import Link from "next/link";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { RequestStatusPill } from "@/components/StatusPill";
import { requireUser } from "@/lib/current-user";
import { formatDateTime } from "@/lib/format";
import { REQUEST_STATUSES, listRequests, type RequestStatus } from "@/lib/form-requests";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";
const LABEL: Record<RequestStatus, string> = { sent: "Sent", opened: "Opened", started: "Started", completed: "Completed" };
const when = (d: Date | null) => (d ? formatDateTime(d) : "—");

// F070: every form request with its status (Sent → Opened → Started → Completed) and filters.
export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireUser();
  const raw = (await searchParams).status;
  const status = REQUEST_STATUSES.includes(raw as RequestStatus) ? (raw as RequestStatus) : undefined;
  const { rows, counts, total } = listRequests(status);

  return (
    <Panel title={<><Link href="/forms" className="font-normal text-muted hover:text-ink">Forms</Link><span className="font-normal text-muted">  /  </span>Requests</>}>
      <Content>
        <PageHeader title="Form requests" subtitle="Links staff created for a lead or matter. Clients' visits and typing update the status; nothing is emailed or texted." />
        <nav aria-label="Request status" className="flex self-start gap-[2px] rounded-[9px] border border-line bg-panel p-[3px]">
          {([undefined, ...REQUEST_STATUSES] as const).map((s) => (
            <Link
              key={s ?? "all"}
              href={s ? `/requests?status=${s}` : "/requests"}
              aria-current={status === s ? "page" : undefined}
              className={`flex h-7 items-center gap-[6px] rounded-[6px] px-3 text-[13px] leading-4 ${status === s ? "bg-ground font-medium text-ink" : "text-muted hover:text-ink"}`}
            >
              {s ? LABEL[s] : "All"}<span className="font-mono text-[11px] text-faint">{s ? counts[s] : total}</span>
            </Link>
          ))}
        </nav>
        {rows.length === 0 ? (
          <p className="text-[13px] text-faint">{total === 0 ? "No requests yet. Use Request form on a lead or matter." : "No requests with this status."}</p>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>For</th>
                <th className={`${th} w-[190px]`}>Form</th>
                <th className={`${th} w-[110px]`}>Status</th>
                <th className={`${th} w-[150px]`}>Created</th>
                <th className={`${th} w-[150px]`}>Opened</th>
                <th className={`${th} w-[150px]`}>Started</th>
                <th className={`${th} w-[150px]`}>Completed</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.req.id} data-request-row={r.req.status}>
                  <td className={td}>
                    {r.req.matterId
                      ? <Link href={`/matters/${r.req.matterId}`} className="hover:underline">{r.matterName} <span className="font-mono text-[12px] text-muted">{r.matterNumber}</span></Link>
                      : r.req.leadId
                        ? <Link href={`/leads/${r.req.leadId}/edit`} className="hover:underline">{[r.leadFirst, r.leadLast].filter(Boolean).join(" ")} <span className="text-[12px] text-muted">Lead</span></Link>
                        : "—"}
                    <span className="block text-[12px] text-faint">Link by {r.by}</span>
                  </td>
                  <td className={`${td} text-body`}>{r.formTitle}</td>
                  <td className={td}><RequestStatusPill status={r.req.status} /></td>
                  <td className={`${td} whitespace-nowrap font-mono text-[12px] text-muted`}>{when(r.req.createdAt)}</td>
                  <td className={`${td} whitespace-nowrap font-mono text-[12px] text-muted`}>{when(r.req.openedAt)}</td>
                  <td className={`${td} whitespace-nowrap font-mono text-[12px] text-muted`}>{when(r.req.startedAt)}</td>
                  <td className={`${td} whitespace-nowrap font-mono text-[12px] text-muted`}>{when(r.req.completedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Content>
    </Panel>
  );
}
