import { count, eq, isNull, and } from "drizzle-orm";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { SectionTitle } from "@/components/ui";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/current-user";
import { CASE_TYPES, CASE_TYPE_KEYS, STAGES, type CaseType } from "@/lib/domain";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-11 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";

// Stages per case type (F024). Read-only for now; M8 (F074) makes checklists editable.
export default async function WorkflowsPage() {
  await requireUser();
  const openIn = (t: CaseType, stage: string) =>
    db.select({ n: count() }).from(schema.matter)
      .where(and(eq(schema.matter.caseType, t), eq(schema.matter.stage, stage), isNull(schema.matter.archivedAt))).get()?.n ?? 0;

  return (
    <Panel title="Workflows">
      <Content>
        <PageHeader title="Workflows" subtitle="Each case type has its own stages. The board shows one column per stage." />
        <div className="grid grid-cols-2 gap-12">
          {CASE_TYPE_KEYS.map((t) => (
            <section key={t} aria-label={CASE_TYPES[t]}>
              <SectionTitle>{CASE_TYPES[t]}</SectionTitle>
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className={`${th} w-[48px]`}>#</th>
                    <th className={th}>Stage</th>
                    <th className={`${th} w-[110px] text-right`}>Open matters</th>
                  </tr>
                </thead>
                <tbody>
                  {STAGES[t].map((stage, i) => (
                    <tr key={stage}>
                      <td className={`${td} font-mono text-[12px] text-muted`}>{String(i + 1).padStart(2, "0")}</td>
                      <td className={td} data-stage>{stage}</td>
                      <td className={`${td} text-right font-mono text-[13px] text-body`}>{openIn(t, stage)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      </Content>
    </Panel>
  );
}
