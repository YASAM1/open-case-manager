import Link from "next/link";
import BoardColumns from "@/components/BoardColumns";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";
import { CASE_TYPES, CASE_TYPE_KEYS, STAGES, type CaseType } from "@/lib/domain";
import { listBoardMatters } from "@/lib/matters";

export const dynamic = "force-dynamic";

// Kanban board (F025): one column per stage of the chosen case type.
export default async function BoardPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requireUser();
  const t = (await searchParams).type;
  const caseType: CaseType = t === "family" ? "family" : "pi";
  const matters = listBoardMatters(caseType);

  return (
    <Panel title="Board">
      <Content>
        <PageHeader
          title="Board"
          subtitle={`${matters.length} open ${CASE_TYPES[caseType]} matters · one column per stage`}
          actions={
            // Paper v2 segmented tabs: 1px #E7E6E3 border, 9px radius, 3px padding, #F3F3F1 selected.
            <nav aria-label="Case type" className="flex shrink-0 gap-[2px] rounded-[9px] border border-line bg-panel p-[3px]">
              {CASE_TYPE_KEYS.map((k) => (
                <Link
                  key={k}
                  href={`/board?type=${k}`}
                  aria-current={k === caseType ? "page" : undefined}
                  className={`flex h-7 items-center rounded-[6px] px-3 text-[13px] leading-4 ${k === caseType ? "bg-ground font-medium text-ink" : "text-muted hover:text-ink"}`}
                >
                  {CASE_TYPES[k]}
                </Link>
              ))}
            </nav>
          }
        />
        <BoardColumns stages={[...STAGES[caseType]]} matters={matters} />
      </Content>
    </Panel>
  );
}
