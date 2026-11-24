import Link from "next/link";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";
import { searchRecords, type SearchGroups } from "@/lib/search";

export const dynamic = "force-dynamic";

const GROUPS: [keyof SearchGroups, string][] = [["matters", "Matters"], ["leads", "Leads"], ["people", "People"]];

// Full search results (F076).
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireUser();
  const q = ((await searchParams).q ?? "").slice(0, 200);
  const res = searchRecords(q, me, 25);
  const total = res.matters.length + res.leads.length + res.people.length;
  return (
    <Panel title="Search">
      <Content>
        <PageHeader title={q ? `Results for “${q}”` : "Search"} subtitle={q ? `${total} ${total === 1 ? "match" : "matches"}` : "Use the search icon in the sidebar or ⌘K."} />
        <form action="/search" className="flex max-w-[620px] gap-2">
          <input name="q" defaultValue={q} aria-label="Search" placeholder="Search matters, leads and people" className="h-9 grow rounded-[8px] border border-input bg-panel px-3 text-[14px] outline-none focus:border-primary" />
          <button className="inline-flex h-9 items-center rounded-[8px] bg-primary px-4 text-[13px] font-medium text-white">Search</button>
        </form>
        {GROUPS.map(([k, label]) => res[k].length > 0 && (
          <section key={k} aria-label={label} className="max-w-[820px]">
            <h2 className="pb-2 text-[13px] font-semibold text-ink">{label} · {res[k].length}</h2>
            <ul className="border-t border-line">
              {res[k].map((h) => (
                <li key={h.id} className="border-b border-line-soft py-2">
                  <Link href={h.href} className="text-[14px] text-ink hover:underline">{h.title}</Link>
                  <p className="text-[12px] text-muted">{h.sub}</p>
                  {h.snippet && <p className="text-[12px] text-body">“{h.snippet}”</p>}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {q && total === 0 && <p className="text-[13px] text-faint">No matches.</p>}
      </Content>
    </Panel>
  );
}
