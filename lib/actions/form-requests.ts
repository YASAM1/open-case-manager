"use server";

import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";

export type RequestResult = { ok: true; token: string } | { ok: false; error: string };

// F067: create a form request (its own link) for a matter. Staff copy the link themselves; nothing is sent.
export async function createMatterRequest(matterId: string, formId: string): Promise<RequestResult> {
  const me = await requireUser();
  const m = db.select({ number: schema.matter.number, archivedAt: schema.matter.archivedAt }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { ok: false, error: "Form links can't be created on an archived matter." };
  const form = db.select({ title: schema.intakeForm.title }).from(schema.intakeForm).where(and(eq(schema.intakeForm.id, formId), isNull(schema.intakeForm.archivedAt))).get();
  if (!form) return { ok: false, error: "Choose a form from the list." };
  const id = crypto.randomUUID();
  const token = randomBytes(32).toString("base64url");
  db.transaction((tx) => {
    tx.insert(schema.formRequest).values({ id, formId, token, matterId, createdById: me.id }).run();
    audit(tx, me, "create", "matter", matterId, `Created a link to the form “${form.title}” for ${m.number}`);
  });
  revalidatePath(`/matters/${matterId}`);
  return { ok: true, token };
}

// F068: the same for a lead.
export async function createLeadRequest(leadId: string, formId: string): Promise<RequestResult> {
  const me = await requireUser();
  const l = db.select({ first: schema.lead.firstName, last: schema.lead.lastName, archivedAt: schema.lead.archivedAt }).from(schema.lead).where(eq(schema.lead.id, leadId)).get();
  if (!l || l.archivedAt) return { ok: false, error: "Form links can't be created for an archived lead." };
  const form = db.select({ title: schema.intakeForm.title }).from(schema.intakeForm).where(and(eq(schema.intakeForm.id, formId), isNull(schema.intakeForm.archivedAt))).get();
  if (!form) return { ok: false, error: "Choose a form from the list." };
  const id = crypto.randomUUID();
  const token = randomBytes(32).toString("base64url");
  db.transaction((tx) => {
    tx.insert(schema.formRequest).values({ id, formId, token, leadId, createdById: me.id }).run();
    audit(tx, me, "create", "lead", leadId, `Created a link to the form “${form.title}” for lead ${[l.first, l.last].filter(Boolean).join(" ")}`);
  });
  revalidatePath(`/leads/${leadId}/edit`);
  return { ok: true, token };
}
