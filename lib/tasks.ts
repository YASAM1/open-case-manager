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

// AI drafts waiting for review on matters this person works on (admins see all) (F045).
export function myDraftsToReview(userId: string, role: string) {
  const rows = db
    .select({ id: schema.aiDraft.id, title: schema.aiDraft.title, createdAt: schema.aiDraft.createdAt, matterId: schema.matter.id, matterNumber: schema.matter.number, matterName: schema.matter.name, attorneyId: schema.matter.attorneyId, paralegalId: schema.matter.paralegalId })
    .from(schema.aiDraft)
    .innerJoin(schema.matter, eq(schema.matter.id, schema.aiDraft.matterId))
    .where(and(eq(schema.aiDraft.status, "needs_review"), isNull(schema.matter.archivedAt)))
    .all();
  return rows.filter((r) => role === "admin" || r.attorneyId === userId || r.paralegalId === userId);
}
