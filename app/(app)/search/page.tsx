import Link from "next/link";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";
import { applyLeads, applyMatters, explain, interpret } from "@/lib/nl-search";
import { searchRecords, type SearchGroups } from "@/lib/search";

export const dynamic = "force-dynamic";

const GROUPS: [keyof SearchGroups, string][] = [["matters", "Matters"], ["leads", "Leads"], ["people", "People"]];

// Full search results (F076).
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireUser();
  const q = ((await searchParams).q ?? "").slice(0, 200);
  // F077: a longer, sentence-like query is read as a filter (the AI only picks fixed filter values).
  const nl = q.trim().split(/\s+/).length >= 3 ? await interpret(q, me.id, me.role) : null;
  const filter = nl?.filter && nl.filter.target !== "none" ? nl.filter : null;
  const matterHits = filter?.target === "matters" ? applyMatters(filter, me) : [];
  const leadHits = filter?.target === "leads" ? applyLeads(filter, me) : [];
  const res = filter ? { matters: [], leads: [], people: [] } : searchRecords(q, me, 25);
  const total = filter ? matterHits.length + leadHits.length : res.matters.length + res.leads.length + res.people.length;
  return (
    <Panel title="Search">
      <Content>
        <PageHeader title={q ? `Results for “${q}”` : "Search"} subtitle={q ? `${total} ${total === 1 ? "match" : "matches"}` : "Search by name, or describe what you need in plain English."} />
        <form action="/search" className="flex max-w-[620px] gap-2">
          <input name="q" defaultValue={q} aria-label="Search" placeholder="Search names, or ask: PI matters in Demand with overdue tasks" className="h-9 grow rounded-[8px] border border-input bg-panel px-3 text-[14px] outline-none focus:border-primary" />
          <button className="inline-flex h-9 items-center rounded-[8px] bg-primary px-4 text-[13px] font-medium text-white">Search</button>
        </form>
        {nl?.error && <p role="status" className="max-w-[820px] rounded-[8px] bg-note px-3 py-2 text-[13px] text-ink">{nl.error} Showing name matches instead.</p>}
        {filter && (
          <section aria-label="Filtered results" className="flex max-w-[1000px] flex-col gap-3">
            <p data-nl-explanation className="flex items-center gap-2 text-[14px] text-ink">
              <span className="rounded-[4px] bg-[#EEEBF5] px-[6px] py-px text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#5B4A8A]">AI filter</span>
              {explain(filter)}
            </p>
            {filter.target === "matters" ? (
              matterHits.length === 0 ? <p className="text-[13px] text-faint">No matters match.</p> : (
                <ul className="border-t border-line">
                  {matterHits.map((r) => (
                    <li key={r.id} data-nl-hit className="flex items-center gap-4 border-b border-line-soft py-2 text-[14px]">
                      <Link href={`/matters/${r.id}`} className="min-w-0 grow truncate text-ink hover:underline">{r.name}</Link>
                      <span className="w-[160px] shrink-0 truncate text-[13px] text-body">{r.client}</span>
                      <span className="w-[110px] shrink-0 text-[13px] text-body">{r.stage}</span>
                      <span className="w-[130px] shrink-0 truncate text-[13px] text-body">{r.attorney.name}</span>
                      <span className={`w-[110px] shrink-0 text-right text-[12px] ${r.overdueTasks ? "text-danger" : "text-faint"}`}>{r.overdueTasks ? `${r.overdueTasks} overdue` : "No overdue"}</span>
                    </li>
                  ))}
                </ul>
              )
            ) : leadHits.length === 0 ? <p className="text-[13px] text-faint">No leads match.</p> : (
              <ul className="border-t border-line">
                {leadHits.map((l) => (
                  <li key={l.id} data-nl-hit className="flex items-center gap-4 border-b border-line-soft py-2 text-[14px]">
                    <Link href={`/leads/${l.id}/edit`} className="grow text-ink hover:underline">{[l.firstName, l.lastName].filter(Boolean).join(" ")}</Link>
                    <span className="w-[120px] text-[13px] text-body">{l.status}</span>
                    <span className="w-[160px] text-[13px] text-body">{l.referralSource ?? "—"}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {GROUPS.map(([k, label]) => res[k].length > 0 && (
          <section key={k} aria-label={label} className="max-w-[820px]">
            <h2 className="pb-2 text-[13px] font-semibold text-ink">{label} · {res[k].length}</h2>
            <ul className="border-t border-line">
              {res[k].map((h) => (
                <li key={h.id} className="border-b border-line-soft py-2">
                  <Link href={h.href} className="text-[14px] text-ink hover:underline">{h.title}</Link>
                  <p className="text-[12px] text-muted">{h.sub}</p>
                  {h.snippet && <p data-snippet className="text-[12px] text-body">{h.snippet}</p>}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {q && total === 0 && !filter && <p className="text-[13px] text-faint">No matches.</p>}
      </Content>
    </Panel>
  );
}
