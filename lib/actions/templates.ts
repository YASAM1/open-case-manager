"use server";

import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { checklistSchema, keyDatesSchema } from "@/lib/checklists";
import { requireUser } from "@/lib/current-user";
import { CASE_TYPES, type CaseType } from "@/lib/domain";
import type { ChecklistState } from "@/components/ChecklistEditor";

const parseJson = (s: FormDataEntryValue | null) => { try { return JSON.parse(String(s ?? "[]")); } catch { return null; } };

// F073: save a case type's matter template (admins and attorneys). Audit-logged.
export async function saveTemplate(caseType: CaseType, _prev: ChecklistState, fd: FormData): Promise<ChecklistState> {
  const me = await requireUser(["admin", "attorney"]);
  if (!(caseType in CASE_TYPES)) return { error: "Unknown case type.", attempt: Date.now() };
  const tasks = checklistSchema.safeParse(parseJson(fd.get("tasks")));
  if (!tasks.success) return { error: tasks.error.issues[0]?.message ?? "Check the tasks.", attempt: Date.now() };
  const keyDates = keyDatesSchema.safeParse(parseJson(fd.get("keyDates")));
  if (!keyDates.success) return { error: keyDates.error.issues[0]?.message ?? "Check the key dates.", attempt: Date.now() };
  const values = { tasks: JSON.stringify(tasks.data), keyDates: JSON.stringify(keyDates.data), updatedById: me.id, updatedAt: new Date() };
  db.transaction((tx) => {
    tx.insert(schema.matterTemplate).values({ caseType, ...values }).onConflictDoUpdate({ target: schema.matterTemplate.caseType, set: values }).run();
    audit(tx, me, "update", "template", caseType, `Edited the ${CASE_TYPES[caseType]} matter template: ${tasks.data.length} tasks, ${keyDates.data.length} key dates`);
  });
  revalidatePath("/settings/templates");
  return { ok: true, attempt: Date.now() };
}
