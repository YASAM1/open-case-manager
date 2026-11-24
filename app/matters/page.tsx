import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { CASE_TYPES } from "@/lib/domain";
import { listOpenMatters } from "@/lib/matters";

export const dynamic = "force-dynamic";

// Table styles follow the Paper v2 tables (header 32px · 12px #8E8D88, rows 48px · 14px, #F0EFEC rules).
const th = "h-8 border-b border-line px-0 pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";

export default async function MattersPage() {
  const rows = listOpenMatters();
  const pi = rows.filter((r) => r.caseType === "pi").length;

  return (
    <Panel title="Matters">
      <Content>
        <PageHeader
          title="Matters"
          subtitle={`${rows.length} open · ${pi} Personal Injury · ${rows.length - pi} Family Law`}
          actions={
            <div className="flex gap-2">
              <Link href="/archive" className={btnSecondary}>Archive</Link>
              <Link href="/matters/new" className={btnPrimary}>+ New matter</Link>
            </div>
          }
        />
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Client</th>
              <th className={th}>Matter</th>
              <th className={`${th} w-[150px]`}>Case type</th>
              <th className={`${th} w-[140px]`}>Stage</th>
              <th className={`${th} w-[190px]`}>Attorney</th>
              <th className={`${th} w-[150px]`}>Referral source</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className={td}>
                  {r.client}
                  {r.extraClients > 0 && <span className="text-muted"> +{r.extraClients}</span>}
                  {r.clientPhone && <div className="font-mono text-[11px] leading-[14px] text-muted">{r.clientPhone}</div>}
                </td>
                <td className={td}>
                  <Link href={`/matters/${r.id}`} className="font-medium hover:underline">{r.name}</Link>
                  <div className="font-mono text-[11px] leading-[14px] text-muted">{r.number}</div>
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
              </tr>
            ))}
          </tbody>
        </table>
      </Content>
    </Panel>
  );
}
