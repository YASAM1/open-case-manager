import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ChecklistItem, KeyDateItem } from "@/lib/checklists";
import type { CaseType } from "@/lib/domain";

// Starting defaults; the database copy (editable in Settings → Templates) is what new matters use.
const DEFAULTS: Record<CaseType, { tasks: ChecklistItem[]; keyDates: KeyDateItem[] }> = {
  pi: {
    tasks: [
      { title: "Open claim with insurer", dueInDays: 3, owner: "paralegal" },
      { title: "Send letter of representation", dueInDays: 2, owner: "attorney" },
    ],
    keyDates: [{ label: "30-day case review", daysAfterOpening: 30 }],
  },
  family: {
    tasks: [
      { title: "Run initial financial intake", dueInDays: 5, owner: "paralegal" },
      { title: "Schedule strategy meeting with client", dueInDays: 7, owner: "attorney" },
    ],
    keyDates: [{ label: "60-day case review", daysAfterOpening: 60 }],
  },
};

export function getTemplate(caseType: CaseType) {
  let row = db.select().from(schema.matterTemplate).where(eq(schema.matterTemplate.caseType, caseType)).get();
  if (!row) {
    db.insert(schema.matterTemplate).values({ caseType, tasks: JSON.stringify(DEFAULTS[caseType].tasks), keyDates: JSON.stringify(DEFAULTS[caseType].keyDates) }).onConflictDoNothing().run();
    row = db.select().from(schema.matterTemplate).where(eq(schema.matterTemplate.caseType, caseType)).get()!;
  }
  const by = row.updatedById ? db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, row.updatedById)).get()?.name ?? null : null;
  return { caseType, tasks: JSON.parse(row.tasks) as ChecklistItem[], keyDates: JSON.parse(row.keyDates) as KeyDateItem[], updatedAt: row.updatedAt, updatedBy: by };
}
