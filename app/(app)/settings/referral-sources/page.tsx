import { count, eq } from "drizzle-orm";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { AddSourceForm, RenameSource } from "@/components/ReferralSourceForms";
import { btnSecondary } from "@/components/ui";
import { db, schema } from "@/db";
import { addReferralSource, renameReferralSource, setReferralSourceArchived } from "@/lib/actions/referral-sources";
import { requireUser } from "@/lib/current-user";
import { listReferralSources } from "@/lib/referral-sources";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";

// F122: the one shared referral-source list used by leads, matters and (M7) the intake form.
export default async function ReferralSourcesPage() {
  await requireUser(["admin"]);
  const rows = listReferralSources(true);
  const uses = (label: string) => ({
    leads: db.select({ n: count() }).from(schema.lead).where(eq(schema.lead.referralSource, label)).get()?.n ?? 0,
    matters: db.select({ n: count() }).from(schema.matter).where(eq(schema.matter.referralSource, label)).get()?.n ?? 0,
  });

  return (
    <Panel title="Referral sources">
      <Content>
        <PageHeader title="Referral sources" subtitle="One list for a lead's source, a matter's referral source and the intake form's “How did you hear about us?”" />
        <AddSourceForm action={addReferralSource} />
        <table className="w-full max-w-[880px] border-collapse">
          <thead>
            <tr>
              <th className={`${th} w-[48px]`}>#</th>
              <th className={th}>Source</th>
              <th className={`${th} w-[90px] text-right`}>Leads</th>
              <th className={`${th} w-[90px] text-right`}>Matters</th>
              <th className={`${th} w-[330px] text-right`}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const u = uses(r.label);
              return (
                <tr key={r.id} data-source={r.label} className={r.archivedAt ? "text-faint" : undefined}>
                  <td className={`${td} font-mono text-[12px] text-muted`}>{String(i + 1).padStart(2, "0")}</td>
                  <td className={`${td} ${r.archivedAt ? "text-faint" : ""}`}>
                    {r.label}{r.archivedAt && <span className="ml-2 text-[12px] text-faint">Archived</span>}
                  </td>
                  <td className={`${td} text-right font-mono text-[12px] text-body`}>{u.leads}</td>
                  <td className={`${td} text-right font-mono text-[12px] text-body`}>{u.matters}</td>
                  <td className={`${td} pr-0`}>
                    <div className="flex items-center justify-end gap-2">
                      {!r.archivedAt && <RenameSource action={renameReferralSource.bind(null, r.id)} label={r.label} />}
                      <form action={setReferralSourceArchived.bind(null, r.id, !r.archivedAt)}>
                        <button type="submit" className={btnSecondary} aria-label={`${r.archivedAt ? "Restore" : "Archive"} ${r.label}`}>{r.archivedAt ? "Restore" : "Archive"}</button>
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Content>
    </Panel>
  );
}
