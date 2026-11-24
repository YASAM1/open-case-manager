import Link from "next/link";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { btnPrimary, inputCls } from "@/components/ui";
import { searchConflicts } from "@/lib/conflicts";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";

export default async function ConflictsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = String((await searchParams).q ?? "").slice(0, 120);
  const hits = q ? searchConflicts(q) : [];
  const tooShort = q.trim().length > 0 && q.trim().length < 2;

  return (
    <Panel title="Conflict check">
      <Content>
        <PageHeader
          title="Conflict check"
          subtitle="Searches every client, related person (opposing parties, counsel, adjusters…) and lead, including archived matters."
        />

        <form role="search" action="/conflicts" className="flex max-w-[640px] gap-2">
          <label htmlFor="q" className="sr-only">Name to search</label>
          <input id="q" name="q" defaultValue={q} placeholder="Person or company name" className={inputCls} autoComplete="off" />
          <button type="submit" className={`${btnPrimary} shrink-0 whitespace-nowrap`}>Search</button>
        </form>

        {tooShort && <p role="status" className="text-[13px] text-muted">Type at least 2 characters.</p>}

        {q && !tooShort && (
          <section aria-label="Results">
            <p role="status" className="pb-3 text-[13px] text-body">
              {hits.length === 0 ? (
                <><strong className="font-semibold text-ink">No matches</strong> for “{q}”.</>
              ) : (
                <><strong className="font-semibold text-ink">{hits.length} {hits.length === 1 ? "match" : "matches"}</strong> for “{q}”. Review each one before opening a matter.</>
              )}
            </p>
            {hits.length > 0 && (
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className={th}>Name found</th>
                    <th className={`${th} w-[190px]`}>Role</th>
                    <th className={th}>Matter or lead</th>
                    <th className={`${th} w-[110px]`}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {hits.map((h, i) => (
                    <tr key={`${h.kind}-${h.recordId}-${h.role}-${i}`}>
                      <td className={`${td} font-medium`}>{h.name}</td>
                      <td className={`${td} text-body`}>{h.role}</td>
                      <td className={td}>
                        <Link href={h.kind === "matter" ? `/matters/${h.recordId}` : `/leads/${h.recordId}/edit`} className="hover:underline">
                          {h.recordLabel}
                        </Link>
                        {h.recordNumber && <div className="font-mono text-[11px] leading-[14px] text-muted">{h.recordNumber}</div>}
                      </td>
                      <td className={`${td} text-[13px] ${h.archived ? "text-faint" : "text-body"}`}>{h.archived ? "Archived" : "Open"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}
      </Content>
    </Panel>
  );
}
