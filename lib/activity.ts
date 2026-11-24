import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatBytes } from "@/lib/document-rules";

export type ActivityKind = "note" | "document" | "email" | "form" | "stage" | "automation" | "ai" | "audit";

export type ActivityItem = {
  id: string;
  at: Date;
  kind: ActivityKind;
  title: string;
  detail: string | null; // trigger, who, or a short preview
  body?: string; // full text (notes)
  ai?: { summary: string | null; flagged: boolean; note: string | null }; // F116 read-out of synced email
};

// Stage moves are recorded in the audit log ("… stage Treatment → Demand"); show them as their own type.
const STAGE_CHANGE = /\bstage [^→]+ → /;

// A matter's Activity timeline (F029, F046, F051): notes, documents, emails, stage changes, automations,
// AI steps and other audit entries, merged and sorted newest first.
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

  const emails = db.select().from(schema.emailMessage).where(eq(schema.emailMessage.matterId, matterId)).all();
  const preview = (s: string) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > 140 ? `${t.slice(0, 140)}…` : t; };

  const forms = db.select({ s: schema.formSubmission, title: schema.intakeForm.title })
    .from(schema.formSubmission).innerJoin(schema.intakeForm, eq(schema.intakeForm.id, schema.formSubmission.formId))
    .where(eq(schema.formSubmission.matterId, matterId)).all();

  return [
    ...forms.map(({ s, title }): ActivityItem => {
      const answers = (JSON.parse(s.answers) as { label: string; value: string }[]).filter((a) => a.value);
      const files = JSON.parse(s.files) as unknown[];
      return {
        id: `form-${s.id}`, at: s.createdAt, kind: "form", title: `Form answers: ${title}`,
        detail: `Submitted by the client through a form link${files.length ? ` · ${files.length} file(s) attached` : ""}`,
        body: answers.map((a) => `${a.label}: ${a.value}`).join("\n"),
        ...(s.aiAnalyzedAt || s.aiFlagged ? { ai: { summary: s.aiSummary, flagged: !!s.aiFlagged, note: s.aiFlagNote } } : {}),
      };
    }),
    ...notes.map((n): ActivityItem => ({ id: `note-${n.id}`, at: n.at, kind: "note", title: `Note by ${n.author}`, detail: null, body: n.body })),
    ...uploads.map((u): ActivityItem => ({
      id: `doc-${u.id}`, at: u.at, kind: "document",
      title: u.version === 1 ? `Uploaded document ${u.fileName}` : `Uploaded version ${u.version} of ${u.fileName}`,
      detail: `${u.by} · ${formatBytes(u.sizeBytes)}`,
    })),
    ...emails.map((e): ActivityItem => ({
      id: `email-${e.id}`, at: e.sentAt, kind: "email",
      title: e.direction === "inbound" ? `Email from ${e.fromAddress}: ${e.subject}` : `Email to ${e.toAddress}: ${e.subject}`,
      detail: `${e.source === "gmail" ? "Gmail" : "Logged by hand"} · ${preview(e.body)}`,
      ...(e.aiAnalyzedAt || e.aiFlagged ? { ai: { summary: e.aiSummary, flagged: !!e.aiFlagged, note: e.aiFlagNote } } : {}),
    })),
    ...runs.map((r): ActivityItem => ({
      id: `run-${r.id}`, at: r.createdAt, kind: "automation",
      title: `Automation: ${r.name} created ${r.tasksCreated} ${r.tasksCreated === 1 ? "task" : "tasks"}`,
      detail: `Trigger: ${r.trigger}`,
    })),
    ...drafts.map((d): ActivityItem => ({
      id: `draft-${d.id}`, at: d.createdAt, kind: "ai",
      title: d.status === "skipped" ? `AI step skipped: ${d.error?.replace(/^AI step skipped: /, "") ?? "not run"}`
        : d.status === "failed" ? `AI step failed: ${d.title} — ${d.error ?? "unknown error"}`
        : `AI step: ${d.title} — ${d.status === "drafting" ? "drafting" : d.status === "needs_review" ? "needs review" : d.status}`,
      detail: d.model ? `Model ${d.model}` : null,
    })),
    // "Sent" and "Logged … email" audit rows duplicate the email item itself, so the timeline shows the email only
    // (the audit log keeps both).
    ...audits.filter((a) => a.action !== "send" && !/^Logged a (received|sent) email /.test(a.summary)).map((a): ActivityItem => ({ id: `audit-${a.id}`, at: a.at, kind: STAGE_CHANGE.test(a.summary) ? "stage" : "audit", title: a.summary, detail: a.userName })),
  ].sort((x, y) => y.at.getTime() - x.at.getTime());
}
