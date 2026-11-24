import Link from "next/link";
import { restoreLead } from "@/app/leads/actions";
import { restoreMatter } from "@/app/matters/actions";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { SectionTitle, btnSecondary } from "@/components/ui";
import { listArchivedLeads, listArchivedMatters } from "@/lib/archive";
import { CASE_TYPES } from "@/lib/domain";
import { formatDateTime } from "@/lib/format";
import { personName } from "@/lib/matters";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";

function Archived({ by, at }: { by: string | null; at: Date | null }) {
  return (
    <td className={`${td} text-[13px] text-body`}>
      {by ?? "Unknown"}
      <div className="font-mono text-[11px] leading-[14px] text-muted">{formatDateTime(at)}</div>
    </td>
  );
}

export default async function ArchivePage() {
  const matters = listArchivedMatters();
  const leads = listArchivedLeads();

  return (
    <Panel title="Archive">
      <Content>
        <PageHeader
          title="Archive"
          subtitle="Archived matters and leads are hidden from lists, never deleted. Restore puts them back as they were."
        />

        <section aria-label="Archived matters">
          <SectionTitle>Matters</SectionTitle>
          {matters.length === 0 ? (
            <p className="border-t border-line pt-3 text-[13px] text-faint">No archived matters.</p>
          ) : (
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={th}>Matter</th>
                  <th className={`${th} w-[150px]`}>Case type</th>
                  <th className={`${th} w-[140px]`}>Stage</th>
                  <th className={`${th} w-[220px]`}>Archived by</th>
                  <th className={`${th} w-[110px]`} aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {matters.map((m) => (
                  <tr key={m.id}>
                    <td className={td}>
                      <Link href={`/matters/${m.id}`} className="font-medium hover:underline">{m.name}</Link>
                      <div className="font-mono text-[11px] leading-[14px] text-muted">{m.number}</div>
                    </td>
                    <td className={`${td} text-body`}>{CASE_TYPES[m.caseType]}</td>
                    <td className={`${td} text-body`}>{m.stage}</td>
                    <Archived by={m.archivedBy} at={m.archivedAt} />
                    <td className={`${td} text-right`}>
                      <form action={restoreMatter.bind(null, m.id)}>
                        <button type="submit" className={btnSecondary} aria-label={`Restore ${m.name}`}>Restore</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section aria-label="Archived leads">
          <SectionTitle>Leads</SectionTitle>
          {leads.length === 0 ? (
            <p className="border-t border-line pt-3 text-[13px] text-faint">No archived leads.</p>
          ) : (
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={th}>Lead</th>
                  <th className={`${th} w-[150px]`}>Case type</th>
                  <th className={`${th} w-[140px]`}>Status</th>
                  <th className={`${th} w-[220px]`}>Archived by</th>
                  <th className={`${th} w-[110px]`} aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id}>
                    <td className={`${td} font-medium`}>{personName(l)}</td>
                    <td className={`${td} text-body`}>{CASE_TYPES[l.caseType]}</td>
                    <td className={`${td} text-body`}>{l.status}</td>
                    <Archived by={l.archivedBy} at={l.archivedAt} />
                    <td className={`${td} text-right`}>
                      <form action={restoreLead.bind(null, l.id)}>
                        <button type="submit" className={btnSecondary} aria-label={`Restore ${personName(l)}`}>Restore</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </Content>
    </Panel>
  );
}
