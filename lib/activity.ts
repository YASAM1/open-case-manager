import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatBytes } from "@/lib/document-rules";

export type ActivityItem = {
  id: string;
  at: Date;
  kind: "automation" | "audit" | "note" | "document";
  title: string;
  detail: string | null; // trigger or who
  body?: string; // full text (notes)
};

// A matter's history (F029): audit entries + automation runs, newest first. Notes (F046); M5 (F051) adds documents and emails.
export function getMatterActivity(matterId: string): ActivityItem[] {
  const runs = db.select().from(schema.automationRun).where(eq(schema.automationRun.matterId, matterId)).all();
  const drafts = db.select().from(schema.aiDraft).where(eq(schema.aiDraft.matterId, matterId)).all();
  const linkIds = db.select({ id: schema.matterPerson.id }).from(schema.matterPerson).where(eq(schema.matterPerson.matterId, matterId)).all().map((r) => r.id);

  const audits = db
    .select()
    .from(schema.auditLog)
    .where(
      linkIds.length
        ? inArray(schema.auditLog.entityId, [matterId, ...linkIds])
        : and(eq(schema.auditLog.entityType, "matter"), eq(schema.auditLog.entityId, matterId)),
    )
    .orderBy(desc(schema.auditLog.at))
    .all();

  const notes = db
    .select({ id: schema.note.id, body: schema.note.body, at: schema.note.createdAt, author: schema.user.name })
    .from(schema.note)
    .innerJoin(schema.user, eq(schema.user.id, schema.note.authorId))
    .where(eq(schema.note.matterId, matterId))
    .all();

  const uploads = db
    .select({ id: schema.documentVersion.id, version: schema.documentVersion.version, fileName: schema.documentVersion.fileName, sizeBytes: schema.documentVersion.sizeBytes, at: schema.documentVersion.createdAt, by: schema.user.name })
    .from(schema.documentVersion)
    .innerJoin(schema.document, eq(schema.document.id, schema.documentVersion.documentId))
    .innerJoin(schema.user, eq(schema.user.id, schema.documentVersion.uploadedById))
    .where(eq(schema.document.matterId, matterId))
    .all();

  return [
    ...uploads.map((u): ActivityItem => ({
      id: `doc-${u.id}`, at: u.at, kind: "document",
      title: u.version === 1 ? `Uploaded document ${u.fileName}` : `Uploaded version ${u.version} of ${u.fileName}`,
      detail: `${u.by} · ${formatBytes(u.sizeBytes)}`,
    })),
    ...notes.map((n): ActivityItem => ({ id: `note-${n.id}`, at: n.at, kind: "note", title: `Note by ${n.author}`, detail: null, body: n.body })),
    ...runs.map((r): ActivityItem => ({
      id: `run-${r.id}`, at: r.createdAt, kind: "automation",
      title: `Automation: ${r.name} created ${r.tasksCreated} ${r.tasksCreated === 1 ? "task" : "tasks"}`,
      detail: r.trigger,
    })),
    ...drafts.map((d): ActivityItem => ({
      id: `draft-${d.id}`, at: d.createdAt, kind: "automation",
      title: d.status === "skipped" ? `AI step skipped: ${d.error?.replace(/^AI step skipped: /, "") ?? "not run"}`
        : d.status === "failed" ? `AI step failed: ${d.title} — ${d.error ?? "unknown error"}`
        : `AI step: ${d.title} — ${d.status === "drafting" ? "drafting" : d.status === "needs_review" ? "needs review" : d.status}`,
      detail: d.model ? `Model ${d.model}` : null,
    })),
    ...audits.map((a): ActivityItem => ({ id: `audit-${a.id}`, at: a.at, kind: "audit", title: a.summary, detail: a.userName })),
  ].sort((x, y) => y.at.getTime() - x.at.getTime());
}
