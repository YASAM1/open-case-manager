import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { FormField } from "@/lib/form-fields";

// Public lookup by request token (F067): the request, its form and what it's for. Only live forms.
export function getPublicRequest(token: string) {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return null;
  const r = db.select({ req: schema.formRequest, form: schema.intakeForm })
    .from(schema.formRequest).innerJoin(schema.intakeForm, eq(schema.intakeForm.id, schema.formRequest.formId))
    .where(eq(schema.formRequest.token, token)).get();
  if (!r || r.form.archivedAt) return null;
  return {
    request: r.req,
    form: { id: r.form.id, title: r.form.title, intro: r.form.intro, caseType: r.form.caseType, fieldList: JSON.parse(r.form.fields) as FormField[] },
  };
}

// Requests for one matter (F067), newest first.
export function matterRequests(matterId: string) {
  return db.select({ req: schema.formRequest, formTitle: schema.intakeForm.title, by: schema.user.name })
    .from(schema.formRequest)
    .innerJoin(schema.intakeForm, eq(schema.intakeForm.id, schema.formRequest.formId))
    .innerJoin(schema.user, eq(schema.user.id, schema.formRequest.createdById))
    .where(eq(schema.formRequest.matterId, matterId))
    .orderBy(desc(schema.formRequest.createdAt)).all();
}

// Requests for one lead (F068), newest first.
export function leadRequests(leadId: string) {
  return db.select({ req: schema.formRequest, formTitle: schema.intakeForm.title, by: schema.user.name })
    .from(schema.formRequest)
    .innerJoin(schema.intakeForm, eq(schema.intakeForm.id, schema.formRequest.formId))
    .innerJoin(schema.user, eq(schema.user.id, schema.formRequest.createdById))
    .where(eq(schema.formRequest.leadId, leadId))
    .orderBy(desc(schema.formRequest.createdAt)).all();
}

// F069: the first visit marks a request Opened (signed-in staff previews don't count).
export function markOpened(requestId: string) {
  db.update(schema.formRequest).set({ status: "opened", openedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.formRequest.id, requestId), eq(schema.formRequest.status, "sent"))).run();
}

export const REQUEST_STATUSES = ["sent", "opened", "started", "completed"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

// /requests (F070): every request with what it's for, newest first, plus counts per status.
export function listRequests(status?: RequestStatus) {
  const rows = db.select({
    req: schema.formRequest, formTitle: schema.intakeForm.title, by: schema.user.name,
    matterName: schema.matter.name, matterNumber: schema.matter.number, leadFirst: schema.lead.firstName, leadLast: schema.lead.lastName,
  })
    .from(schema.formRequest)
    .innerJoin(schema.intakeForm, eq(schema.intakeForm.id, schema.formRequest.formId))
    .innerJoin(schema.user, eq(schema.user.id, schema.formRequest.createdById))
    .leftJoin(schema.matter, eq(schema.matter.id, schema.formRequest.matterId))
    .leftJoin(schema.lead, eq(schema.lead.id, schema.formRequest.leadId))
    .orderBy(desc(schema.formRequest.createdAt)).all();
  const counts = Object.fromEntries(REQUEST_STATUSES.map((s) => [s, rows.filter((r) => r.req.status === s).length])) as Record<RequestStatus, number>;
  return { rows: status ? rows.filter((r) => r.req.status === status) : rows, counts, total: rows.length };
}
