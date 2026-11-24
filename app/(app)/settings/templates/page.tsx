import Link from "next/link";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";
import { CASE_TYPES, CASE_TYPE_KEYS } from "@/lib/domain";
import { formatDateTime } from "@/lib/format";
import { getTemplate } from "@/lib/templates";

export const dynamic = "force-dynamic";

// F073: one matter template per case type — default tasks and key dates for every new matter.
export default async function TemplatesPage() {
  const me = await requireUser();
  const canEdit = me.role !== "paralegal";
  return (
    <Panel title="Templates">
      <Content>
        <PageHeader title="Matter templates" subtitle="Every new matter of a case type gets these tasks and key dates, plus its first stage's checklist." />
        <div className="grid max-w-[1000px] grid-cols-2 gap-6">
          {CASE_TYPE_KEYS.map((t) => {
            const tpl = getTemplate(t);
            return (
              <section key={t} aria-label={`${CASE_TYPES[t]} template`} className="flex flex-col gap-3 rounded-[12px] border border-line bg-card-soft p-[18px]">
                <div className="flex items-center justify-between">
                  <h2 className="text-[14px] font-semibold leading-[18px] text-ink">{CASE_TYPES[t]}</h2>
                  <Link href={`/settings/templates/${t}`} className="text-[13px] font-medium text-primary hover:underline">{canEdit ? "Edit" : "View"}</Link>
                </div>
                <ul className="flex flex-col gap-1 text-[13px] leading-5 text-body">
                  {tpl.tasks.map((x, i) => <li key={i}>• {x.title} <span className="text-faint">· due in {x.dueInDays} days · {x.owner}</span></li>)}
                  {tpl.keyDates.map((k, i) => <li key={`k${i}`}>◷ {k.label} <span className="text-faint">· {k.daysAfterOpening} days after opening</span></li>)}
                </ul>
                <p className="text-[12px] text-faint">{tpl.updatedBy ? `Last edited by ${tpl.updatedBy} · ${formatDateTime(tpl.updatedAt)}` : "Default template"}</p>
              </section>
            );
          })}
        </div>
      </Content>
    </Panel>
  );
}
