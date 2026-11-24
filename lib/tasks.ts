import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";

// Open tasks owned by one person across all open matters, soonest due first (F042).
export function listMyOpenTasks(userId: string) {
  return db
    .select({
      id: schema.task.id, title: schema.task.title, dueDate: schema.task.dueDate, source: schema.task.source,
      matterId: schema.matter.id, matterNumber: schema.matter.number, matterName: schema.matter.name,
    })
    .from(schema.task)
    .innerJoin(schema.matter, eq(schema.matter.id, schema.task.matterId))
    .where(and(eq(schema.task.ownerId, userId), isNull(schema.task.completedAt), isNull(schema.matter.archivedAt)))
    .all()
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.title.localeCompare(b.title));
}
