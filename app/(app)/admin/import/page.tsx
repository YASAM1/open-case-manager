import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import LegacyImport from "@/components/LegacyImport";
import { Panel } from "@/components/Panel";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/current-user";
import { formatDateTime } from "@/lib/format";
import { importedCount } from "@/lib/legacy-import";

export const dynamic = "force-dynamic";

// Admin → Import (F130): bring the old intake tracker in from CSV. Admins only; other roles get the 403 page.
export default async function ImportPage() {
  await requireUser(["admin"]);
  const recent = db.select().from(schema.auditLog)
    .where(and(eq(schema.auditLog.action, "import"), eq(schema.auditLog.entityType, "firm")))
    .orderBy(desc(schema.auditLog.at)).limit(5).all();
  const imported = importedCount();

  return (
    <Panel title="Admin">
      <div className="flex flex-col gap-8 px-14 pb-12 pt-10">
        <div className="flex flex-col gap-[18px]">
          <div className="flex flex-col gap-[6px]">
            <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">Import legacy tracker</h1>
            <p className="text-[14px] leading-[18px] text-muted">
              Upload the old intake tracker as CSV. The preview cleans up dates, phone numbers, names and statuses, and flags anything it can&apos;t read, duplicate file numbers and conflict-search matches before anything is saved.
            </p>
          </div>
          <nav aria-label="Admin sections" className="flex gap-6 border-b border-line">
            <Link href="/admin" className="-mb-px flex pb-[10px] text-[13px] leading-4 text-muted hover:text-ink">Performance</Link>
            <Link href="/admin?tab=ai" className="-mb-px flex pb-[10px] text-[13px] leading-4 text-muted hover:text-ink">AI spend</Link>
            <Link href="/admin/import" aria-current="page" className="-mb-px flex border-b-2 border-ink pb-[10px] text-[13px] font-semibold leading-4 text-ink">Import</Link>
          </nav>
        </div>

        <LegacyImport />

        <section aria-label="Recent imports" className="flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold leading-[18px] text-ink">Recent imports <span className="font-mono text-[12px] font-normal text-faint">{imported} records from the tracker so far</span></h2>
          {recent.length === 0 ? (
            <p className="text-[13px] text-faint">No imports yet.</p>
          ) : (
            <ul className="flex flex-col">
              {recent.map((r) => (
                <li key={r.id} className="flex min-h-10 items-center gap-4 border-b border-line-soft py-2 text-[13px] last:border-0">
                  <span className="w-[170px] shrink-0 font-mono text-[12px] text-muted">{formatDateTime(r.at)}</span>
                  <span className="w-[130px] shrink-0 text-ink">{r.userName}</span>
                  <span className="min-w-0 grow text-body">{r.summary}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Panel>
  );
}
