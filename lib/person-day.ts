import { and, eq, gte, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayRange } from "@/lib/agents-people";
import { formatMoney } from "@/lib/format";

// A person's day (F115) — ONLY from work records the app already keeps: tasks they completed, time they logged,
// things they sent (emails, invoices, documents, form requests) and approvals they gave (AI drafts, conflict checks).
// There is no screen capture, keystroke logging or idle tracking anywhere in the app.
export type DayItem = { at: Date; text: string; matter: { id: string; name: string } | null; detail?: string };

export function personDay(userId: string, now = new Date()) {
  const { start, end, iso } = todayRange(now);
  const inDay = (d: Date | null) => !!d && d >= start && d < end;
  const user = db.select().from(schema.user).where(eq(schema.user.id, userId)).get();
  if (!user) return null;
  const matters = new Map(db.select({ id: schema.matter.id, name: schema.matter.name }).from(schema.matter).all().map((m) => [m.id, m]));
  const mat = (id: string | null | undefined) => (id ? matters.get(id) ?? null : null);

  const tasks: DayItem[] = db.select().from(schema.task).where(eq(schema.task.completedById, userId)).all()
    .filter((t) => inDay(t.completedAt)).map((t) => ({ at: t.completedAt!, text: t.title, matter: mat(t.matterId) }));

  const time = db.select().from(schema.timeEntry).where(and(eq(schema.timeEntry.userId, userId), eq(schema.timeEntry.date, iso))).all();
  const timeItems: DayItem[] = time.map((e) => ({ at: e.createdAt, text: e.description || "Time entry", matter: mat(e.matterId), detail: `${(e.tenths / 10).toFixed(1)} h${e.billable ? "" : " · non-billable"}${e.source === "timer" && !e.endedAt ? " · timer running" : ""}` }));

  const sent: DayItem[] = [
    ...db.select().from(schema.emailMessage).where(and(eq(schema.emailMessage.createdById, userId), eq(schema.emailMessage.direction, "outbound"), gte(schema.emailMessage.sentAt, start), lt(schema.emailMessage.sentAt, end))).all()
      .map((m) => ({ at: m.sentAt, text: `Email · ${m.subject}`, matter: mat(m.matterId) })),
    ...db.select().from(schema.invoice).where(eq(schema.invoice.sentById, userId)).all().filter((i) => inDay(i.sentAt))
      .map((i) => ({ at: i.sentAt!, text: `Invoice ${i.number} · ${formatMoney(i.totalCents)}`, matter: mat(i.matterId) })),
    ...db.select({ v: schema.documentVersion, title: schema.document.title, matterId: schema.document.matterId }).from(schema.documentVersion)
      .innerJoin(schema.document, eq(schema.document.id, schema.documentVersion.documentId))
      .where(and(eq(schema.documentVersion.uploadedById, userId), gte(schema.documentVersion.createdAt, start), lt(schema.documentVersion.createdAt, end))).all()
      .map((r) => ({ at: r.v.createdAt, text: `Document · ${r.title}`, matter: mat(r.matterId) })),
    ...db.select().from(schema.formRequest).where(and(eq(schema.formRequest.createdById, userId), gte(schema.formRequest.createdAt, start), lt(schema.formRequest.createdAt, end))).all()
      .map((r) => ({ at: r.createdAt, text: "Form request link created", matter: mat(r.matterId) })),
  ];

  const approvals: DayItem[] = [
    ...db.select().from(schema.aiDraft).where(eq(schema.aiDraft.reviewedById, userId)).all().filter((d) => inDay(d.reviewedAt))
      .map((d) => ({ at: d.reviewedAt!, text: `${d.status === "approved" ? "Approved" : "Sent back"} AI draft · ${d.title.replace(/^Draft /, "")}`, matter: mat(d.matterId) })),
    ...db.select().from(schema.conflictCheck).where(eq(schema.conflictCheck.approvedById, userId)).all().filter((c) => inDay(c.approvedAt))
      .map((c) => ({ at: c.approvedAt!, text: `Approved conflict check · ${(JSON.parse(c.names) as string[]).join(", ")}`, matter: mat(c.matterId) })),
  ];

  const byTime = (a: DayItem, b: DayItem) => b.at.getTime() - a.at.getTime();
  return {
    user, tasks: tasks.sort(byTime), time: timeItems.sort(byTime), sent: sent.sort(byTime), approvals: approvals.sort(byTime),
    hours: time.reduce((n, e) => n + e.tenths, 0) / 10,
    dueToday: db.select({ id: schema.task.id }).from(schema.task).where(and(eq(schema.task.ownerId, userId), eq(schema.task.dueDate, iso))).all().length,
  };
}
