import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { btnPrimary } from "@/components/ui";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/current-user";
import { firmRecords } from "@/lib/export";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-11 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";
const LABEL: Record<string, string> = {
  matters: "Matters", leads: "Leads", people: "People (clients and related people)", staff: "Staff",
  tasks: "Tasks", time_entries: "Time entries", invoices: "Invoices", invoice_lines: "Invoice lines",
};

// Data (F101): admin-only export of every firm record as CSV + JSON in one zip. Other roles get the 403 page.
export default async function DataPage() {
  await requireUser(["admin"]);
  const sets = firmRecords();
  const recent = db.select().from(schema.auditLog)
    .where(and(eq(schema.auditLog.action, "export"), eq(schema.auditLog.entityType, "firm")))
    .orderBy(desc(schema.auditLog.at)).limit(5).all();

  return (
    <Panel title="Data">
      <Content>
        <PageHeader
          title="Data"
          subtitle="Export every firm record as CSV and JSON · admins only · every export is recorded in the audit log"
          actions={
            <form method="post" action="/settings/data/export">
              <button type="submit" className={btnPrimary}>
                <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M7 2.5v7M4 6.5l3 3 3-3M2.5 11.5h9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                Export
              </button>
            </form>
          }
        />

        <section aria-label="What the export contains" className="flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold leading-[18px] text-ink">What&apos;s in the zip</h2>
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Records</th>
                <th className={`${th} w-[120px] text-right`}>Rows</th>
                <th className={`${th} w-[420px] pl-8`}>Files</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(sets).map(([k, rows]) => (
                <tr key={k} data-export-set={k}>
                  <td className={td}>{LABEL[k] ?? k}</td>
                  <td className={`${td} text-right font-mono text-[13px]`}>{rows.length}</td>
                  <td className={`${td} whitespace-nowrap pl-8 font-mono text-[12px] text-muted`}>csv/{k}.csv · json/{k}.json</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[13px] leading-[18px] text-muted">Sign-in passwords, sessions and email tokens are never exported. Keep the zip somewhere safe: it holds client records.</p>
        </section>

        <p className="text-[13px] leading-[18px] text-muted">
          Moving from the old intake tracker? <Link href="/admin/import" className="text-ink underline">Import it from CSV</Link> with a preview that cleans up and flags each row.
        </p>

        <section aria-label="Recent exports" className="flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold leading-[18px] text-ink">Recent exports</h2>
          {recent.length === 0 ? (
            <p className="text-[13px] text-faint">No exports yet.</p>
          ) : (
            <ul className="flex flex-col">
              {recent.map((r) => (
                <li key={r.id} className="flex min-h-10 items-center gap-4 border-b border-line-soft py-2 text-[13px] last:border-0">
                  <span className="w-[170px] shrink-0 font-mono text-[12px] text-muted">{formatDateTime(r.at)}</span>
                  <span className="w-[130px] shrink-0 text-ink">{r.userName}</span>
                  <span className="min-w-0 grow truncate text-body">{r.summary}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Content>
    </Panel>
  );
}
