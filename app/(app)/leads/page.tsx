import Link from "next/link";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { StatusPill } from "@/components/StatusPill";
import { CASE_TYPES } from "@/lib/domain";
import { listOpenLeads } from "@/lib/leads";
import { personName } from "@/lib/matters";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";

export default async function LeadsPage() {
  const leads = listOpenLeads();
  const fresh = leads.filter((l) => l.status === "New").length;

  return (
    <Panel title="Leads">
      <Content>
        <PageHeader
          title="Leads"
          subtitle={`${leads.length} prospects · ${fresh} new · not yet open matters`}
          actions={
            <div className="flex gap-2">
              <Link href="/archive" className={btnSecondary}>Archive</Link>
              <Link href="/leads/new" className={btnPrimary}>+ New lead</Link>
            </div>
          }
        />
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Name</th>
              <th className={`${th} w-[170px]`}>Source</th>
              <th className={`${th} w-[150px]`}>Case type</th>
              <th className={`${th} w-[140px]`}>Status</th>
              <th className={`${th} w-[240px]`}>Contact</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id}>
                <td className={`${td} font-medium`}>
                  <Link href={`/leads/${l.id}/edit`} className="hover:underline">{personName(l)}{l.additionalClientName ? ` & ${l.additionalClientName}` : ""}</Link>
                  {l.channel === "web_form" && (
                    <span data-channel="web_form" className="ml-2 rounded-[5px] border border-line px-[6px] py-px align-middle text-[11px] font-normal leading-[14px] text-muted">Source: Web form</span>
                  )}
                </td>
                <td className={`${td} text-body`}>{l.referralSource ?? <span className="text-faint">—</span>}</td>
                <td className={`${td} text-body`}>{CASE_TYPES[l.caseType]}</td>
                <td className={td}><StatusPill status={l.status} /></td>
                <td className={`${td} text-[13px] text-body`}>
                  <div>{l.email ?? <span className="text-faint">No email</span>}</div>
                  {l.phone && <div className="font-mono text-[12px] text-muted">{l.phone}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Content>
    </Panel>
  );
}
