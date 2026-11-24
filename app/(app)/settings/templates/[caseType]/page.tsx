import Link from "next/link";
import { notFound } from "next/navigation";
import ChecklistEditor from "@/components/ChecklistEditor";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { saveTemplate } from "@/lib/actions/templates";
import { requireUser } from "@/lib/current-user";
import { CASE_TYPES, type CaseType } from "@/lib/domain";
import { getTemplate } from "@/lib/templates";

export const dynamic = "force-dynamic";

// F073: edit one case type's matter template.
export default async function EditTemplatePage({ params }: { params: Promise<{ caseType: string }> }) {
  const me = await requireUser();
  const { caseType } = await params;
  if (!(caseType in CASE_TYPES)) notFound();
  const t = caseType as CaseType;
  const tpl = getTemplate(t);
  return (
    <Panel title={<><Link href="/settings/templates" className="font-normal text-muted hover:text-ink">Templates</Link><span className="font-normal text-muted">  /  </span>{CASE_TYPES[t]}</>}>
      <Content>
        <PageHeader title={`${CASE_TYPES[t]} template`} subtitle="Changes apply to matters opened from now on. Existing matters keep their tasks." />
        <ChecklistEditor
          action={saveTemplate.bind(null, t)}
          tasks={tpl.tasks}
          keyDates={tpl.keyDates}
          savedMessage="Saved. New matters use this from now on."
          cancelHref="/settings/templates"
          taskHint="Created when the matter opens, due the given number of days later. Attorney tasks go to the responsible attorney; paralegal tasks go to the matter's paralegal (or the attorney until one is assigned)."
          readOnly={me.role === "paralegal"}
        />
      </Content>
    </Panel>
  );
}
