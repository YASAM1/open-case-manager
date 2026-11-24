import Link from "next/link";
import SolBadge from "@/components/SolBadge";
import { Avatar } from "@/components/Avatar";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { SortHeader } from "@/components/SortHeader";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { CASE_TYPES } from "@/lib/domain";
import { formatDate, todayIso } from "@/lib/format";
import { SORT_KEYS, listOpenMatters, type SortDir, type SortKey } from "@/lib/matters";

export const dynamic = "force-dynamic";

// Table styles follow the Paper v2 tables (header 32px · 12px #8E8D88, rows 48px · 14px, #F0EFEC rules).
const th = "h-8 border-b border-line px-0 pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";

export default async function MattersPage({ searchParams }: { searchParams: Promise<{ sort?: string; dir?: string }> }) {
  const sp = await searchParams;
  // No column is marked sorted until one is clicked; the default order is newest opened first.
  const chosen = (SORT_KEYS as readonly string[]).includes(sp.sort ?? "") ? (sp.sort as SortKey) : null;
  const dir: SortDir = sp.dir === "asc" || sp.dir === "desc" ? sp.dir : chosen === "opened" || !chosen ? "desc" : "asc";
  const rows = listOpenMatters(chosen ?? "opened", dir);
  const today = todayIso();
  const pi = rows.filter((r) => r.caseType === "pi").length;
  const h = { sort: chosen, dir };

  return (
    <Panel title="Matters">
      <Content>
        <PageHeader
          title="Matters"
          subtitle={`${rows.length} open · ${pi} Personal Injury · ${rows.length - pi} Family Law`}
          actions={
            <div className="flex gap-2">
              <Link href="/conflicts" className={btnSecondary}>Conflict check</Link>
              <Link href="/archive" className={btnSecondary}>Archive</Link>
              <Link href="/matters/new" className={btnPrimary}>+ New matter</Link>
            </div>
          }
        />
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Client</th>
              <SortHeader label="Matter" col="matter" {...h} />
              <th className={`${th} w-[112px]`}>Case type</th>
              <SortHeader label="Stage" col="stage" className="w-[108px]" {...h} />
              <SortHeader label="Attorney" col="attorney" className="w-[150px]" {...h} />
              <th className={`${th} w-[118px]`}>Referral source</th>
              <SortHeader label="Opened" col="opened" firstDir="desc" className="w-[104px]" {...h} />
              <SortHeader label="Next deadline" col="deadline" className="w-[136px]" {...h} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className={td}>
                  {r.client}
                  {r.extraClients > 0 && <span className="text-muted"> +{r.extraClients}</span>}
                  {r.clientPhone && <div className="whitespace-nowrap font-mono text-[11px] leading-[14px] text-muted">{r.clientPhone}</div>}
                </td>
                <td className={td}>
                  <Link href={`/matters/${r.id}`} className="font-medium hover:underline">{r.name}</Link>
                  <div className="flex items-center gap-2">
                    <span className="whitespace-nowrap font-mono text-[11px] leading-[14px] text-muted">{r.number}</span>
                    <SolBadge badge={r.sol} />
                  </div>
                </td>
                <td className={`${td} text-body`}>{CASE_TYPES[r.caseType]}</td>
                <td className={`${td} text-body`}>{r.stage}</td>
                <td className={td}>
                  <span className="flex items-center gap-2">
                    <Avatar initials={r.attorney.initials} color={r.attorney.color} />
                    <span className="text-body">{r.attorney.name}</span>
                  </span>
                </td>
                <td className={`${td} text-body`}>{r.referralSource ?? <span className="text-faint">—</span>}</td>
                <td className={`${td} whitespace-nowrap font-mono text-[12px] text-muted`} data-col="opened" data-value={r.openedOn}>{formatDate(r.openedOn)}</td>
                <td className={td} data-col="deadline" data-value={r.nextDeadline?.date ?? ""}>
                  {r.nextDeadline ? (() => {
                    // F126: within 7 days → amber with "in N days"; overdue task → red.
                    const days = Math.round((Date.parse(r.nextDeadline.date) - Date.parse(today)) / 86_400_000);
                    const tone = days < 0 ? "danger" : days <= 7 ? "warn" : null;
                    return (
                      <div data-deadline-tone={tone ?? ""}>
                        <span className={`whitespace-nowrap font-mono text-[12px] ${tone === "danger" ? "font-semibold text-danger" : tone === "warn" ? "font-semibold text-warn" : "text-ink"}`}>
                          {formatDate(r.nextDeadline.date)}
                        </span>
                        {tone && <span className={`ml-1 whitespace-nowrap text-[11px] ${tone === "danger" ? "text-danger" : "text-warn"}`}>{days < 0 ? "overdue" : days === 0 ? "today" : `in ${days}d`}</span>}
                        <div className="truncate text-[12px] leading-4 text-muted">{r.nextDeadline.label}</div>
                      </div>
                    );
                  })() : (
                    <span className="text-faint">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Content>
    </Panel>
  );
}
