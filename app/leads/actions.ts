"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/current-user";
import { eq } from "drizzle-orm";
import {
  changedFields, fieldErrors, leadEditSchema, leadFormSchema, splitName,
  type FormState, type LeadEditValues, type LeadFormValues,
} from "@/lib/validation";

const FIELDS = ["name", "email", "phone", "caseType", "referralSource"] as const;

export async function createLead(_prev: FormState<LeadFormValues>, formData: FormData): Promise<FormState<LeadFormValues>> {
  const me = await getCurrentUser(); // M2 replaces this with the signed-in session + role check
  const raw = Object.fromEntries(FIELDS.map((k) => [k, String(formData.get(k) ?? "")])) as Record<keyof LeadFormValues, string>;
  const parsed = leadFormSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<LeadFormValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;

  const leadId = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(schema.lead).values({
      id: leadId, ...splitName(v.name), email: v.email || null, phone: v.phone || null,
      caseType: v.caseType, referralSource: v.referralSource || null, status: "New",
    }).run();
    audit(tx, me, "create", "lead", leadId, `Created lead ${v.name}`);
  });

  revalidatePath("/leads");
  redirect("/leads");
}

export async function updateLead(leadId: string, _prev: FormState<LeadEditValues>, formData: FormData): Promise<FormState<LeadEditValues>> {
  const me = await getCurrentUser(); // M2 replaces this with the signed-in session + role check
  const keys = [...FIELDS, "status", "notes"] as const;
  const raw = Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")])) as Record<keyof LeadEditValues, string>;
  const parsed = leadEditSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<LeadEditValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;

  const before = db.select().from(schema.lead).where(eq(schema.lead.id, leadId)).get();
  if (!before) return { errors: { form: "This lead no longer exists." } };

  const next = {
    ...splitName(v.name), email: v.email || null, phone: v.phone || null, caseType: v.caseType,
    referralSource: v.referralSource || null, status: v.status, notes: v.notes || null,
  };
  const changed = changedFields(before, next, {
    firstName: "name", lastName: "name", email: "email", phone: "phone", caseType: "case type", referralSource: "source", status: "status", notes: "notes",
  });

  if (changed.length) {
    db.transaction((tx) => {
      tx.update(schema.lead).set({ ...next, updatedAt: new Date() }).where(eq(schema.lead.id, leadId)).run();
      audit(tx, me, "update", "lead", leadId, `Edited lead ${v.name}: ${[...new Set(changed)].join(", ")}`);
    });
  }

  revalidatePath("/leads");
  redirect("/leads");
}

export async function archiveLead(leadId: string): Promise<void> {
  const me = await getCurrentUser(); // M2 replaces this with the signed-in session + role check
  const l = db.select().from(schema.lead).where(eq(schema.lead.id, leadId)).get();
  if (!l || l.archivedAt) return;
  db.transaction((tx) => {
    tx.update(schema.lead).set({ archivedAt: new Date(), archivedById: me.id, updatedAt: new Date() }).where(eq(schema.lead.id, leadId)).run();
    audit(tx, me, "archive", "lead", leadId, `Archived lead ${[l.firstName, l.lastName].filter(Boolean).join(" ")}`);
  });
  revalidatePath("/leads");
  revalidatePath("/archive");
  redirect("/leads");
}

export async function restoreLead(leadId: string): Promise<void> {
  const me = await getCurrentUser(); // M2 replaces this with the signed-in session + role check
  const l = db.select().from(schema.lead).where(eq(schema.lead.id, leadId)).get();
  if (!l || !l.archivedAt) return;
  db.transaction((tx) => {
    tx.update(schema.lead).set({ archivedAt: null, archivedById: null, updatedAt: new Date() }).where(eq(schema.lead.id, leadId)).run();
    audit(tx, me, "restore", "lead", leadId, `Restored lead ${[l.firstName, l.lastName].filter(Boolean).join(" ")}`);
  });
  revalidatePath("/leads");
  revalidatePath("/archive");
}
