import Link from "next/link";
import { notFound } from "next/navigation";
import ChecklistEditor from "@/components/ChecklistEditor";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { saveStageChecklist } from "@/lib/actions/workflows";
import { getStageChecklist } from "@/lib/automations";
import { requireUser } from "@/lib/current-user";
import { CASE_TYPES, STAGES, type CaseType } from "@/lib/domain";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

// F074: edit one stage's automation checklist without code.
export default async function StageChecklistPage({ params }: { params: Promise<{ caseType: string; stage: string }> }) {
  const me = await requireUser();
  const { caseType, stage: rawStage } = await params;
  const stage = decodeURIComponent(rawStage);
  if (!(caseType in CASE_TYPES) || !STAGES[caseType as CaseType].includes(stage)) notFound();
  const t = caseType as CaseType;
  const c = getStageChecklist(t, stage);
  return (
    <Panel title={<><Link href="/settings/workflows" className="font-normal text-muted hover:text-ink">Workflows</Link><span className="font-normal text-muted">  /  </span>{CASE_TYPES[t]} · {stage}</>}>
      <Content>
        <PageHeader
          title={`${stage} checklist`}
          subtitle={`${CASE_TYPES[t]} · runs when a matter enters ${stage} (board or edit form)${c.updatedBy ? ` · last edited by ${c.updatedBy}, ${formatDateTime(c.updatedAt)}` : ""}`}
        />
        <ChecklistEditor
          action={saveStageChecklist.bind(null, t, stage)}
          tasks={c.items}
          savedMessage="Saved. The next matter entering this stage gets these tasks."
          cancelHref="/settings/workflows"
          taskHint="Each task is due the given number of days after the matter enters this stage. Attorney tasks go to the responsible attorney; paralegal tasks to the matter's paralegal (or the attorney if none)."
          readOnly={me.role === "paralegal"}
        />
      </Content>
    </Panel>
  );
}
