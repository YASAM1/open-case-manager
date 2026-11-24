import { and, eq, isNull, like } from "drizzle-orm";
import { db, schema } from "@/db";

export type CalendarItem = { id: string; kind: "task" | "keyDate"; date: string; label: string; matterId: string; matterNumber: string; matterName: string; ownerName?: string | null };

// Open tasks and key dates on open matters for one month (F044).
export function getCalendarItems(month: string): CalendarItem[] {
  const tasks = db
    .select({ id: schema.task.id, date: schema.task.dueDate, label: schema.task.title, matterId: schema.matter.id, matterNumber: schema.matter.number, matterName: schema.matter.name, ownerName: schema.user.name })
    .from(schema.task)
    .innerJoin(schema.matter, eq(schema.matter.id, schema.task.matterId))
    .leftJoin(schema.user, eq(schema.user.id, schema.task.ownerId))
    .where(and(isNull(schema.task.completedAt), isNull(schema.matter.archivedAt), like(schema.task.dueDate, `${month}-%`)))
    .all();
  const dates = db
    .select({ id: schema.keyDate.id, date: schema.keyDate.date, label: schema.keyDate.label, matterId: schema.matter.id, matterNumber: schema.matter.number, matterName: schema.matter.name })
    .from(schema.keyDate)
    .innerJoin(schema.matter, eq(schema.matter.id, schema.keyDate.matterId))
    .where(and(isNull(schema.matter.archivedAt), like(schema.keyDate.date, `${month}-%`)))
    .all();
  return [
    ...dates.map((d) => ({ ...d, kind: "keyDate" as const })),
    ...tasks.map((t) => ({ ...t, date: t.date!, kind: "task" as const })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === b.kind ? 0 : a.kind === "keyDate" ? -1 : 1) || a.label.localeCompare(b.label));
}
