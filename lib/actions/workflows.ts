"use server";

import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { checklistSchema } from "@/lib/checklists";
import { requireUser } from "@/lib/current-user";
import { CASE_TYPES, STAGES, type CaseType } from "@/lib/domain";
import type { ChecklistState } from "@/components/ChecklistEditor";

// F074: save a stage's checklist (admins and attorneys). The next matter entering the stage gets these tasks.
export async function saveStageChecklist(caseType: CaseType, stage: string, _prev: ChecklistState, fd: FormData): Promise<ChecklistState> {
  const me = await requireUser(["admin", "attorney"]);
  if (!(caseType in CASE_TYPES) || !STAGES[caseType].includes(stage)) return { error: "Unknown stage.", attempt: Date.now() };
  let raw: unknown;
  try { raw = JSON.parse(String(fd.get("tasks") ?? "[]")); } catch { return { error: "Check the tasks.", attempt: Date.now() }; }
  const items = checklistSchema.safeParse(raw);
  if (!items.success) return { error: items.error.issues[0]?.message ?? "Check the tasks.", attempt: Date.now() };
  const values = { items: JSON.stringify(items.data), updatedById: me.id, updatedAt: new Date() };
  db.transaction((tx) => {
    tx.insert(schema.stageChecklist).values({ caseType, stage, ...values })
      .onConflictDoUpdate({ target: [schema.stageChecklist.caseType, schema.stageChecklist.stage], set: values }).run();
    audit(tx, me, "update", "workflow", `${caseType}:${stage}`, `Edited the ${CASE_TYPES[caseType]} “${stage}” stage checklist: ${items.data.length} ${items.data.length === 1 ? "task" : "tasks"}`);
  });
  revalidatePath("/settings/workflows");
  return { ok: true, attempt: Date.now() };
}
