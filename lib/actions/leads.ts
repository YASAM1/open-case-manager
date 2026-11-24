"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { eq } from "drizzle-orm";
import {
  changedFields, fieldErrors, leadEditSchema, leadFormSchema, splitName,
  type FormState, type LeadEditValues, type LeadFormValues,
} from "@/lib/validation";
import { checkGate, latestLeadCheck } from "@/lib/conflict-checks";
import { insertMatter } from "@/lib/matter-create";
import { CASE_TYPES } from "@/lib/domain";
import { isAllowedReferral } from "@/lib/referral-sources";

const FIELDS = ["name", "additionalClientName", "contactPreference", "email", "phone", "caseType", "referralSource", "referredBy"] as const;

export async function createLead(_prev: FormState<LeadFormValues>, formData: FormData): Promise<FormState<LeadFormValues>> {
  const me = await requireUser(); // signed-in staff member (any role)
  const raw = Object.fromEntries(FIELDS.map((k) => [k, String(formData.get(k) ?? "")])) as Record<keyof LeadFormValues, string>;
  const parsed = leadFormSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<LeadFormValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;
  if (!isAllowedReferral(v.referralSource)) return { errors: { referralSource: "Choose a source from the list." }, values: raw, attempt: Date.now() };

  const leadId = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(schema.lead).values({
      id: leadId, ...splitName(v.name), additionalClientName: v.additionalClientName || null, contactPreference: v.contactPreference || null, email: v.email || null, phone: v.phone || null,
      caseType: v.caseType, referralSource: v.referralSource || null, referredBy: v.referredBy || null, status: "New",
    }).run();
    audit(tx, me, "create", "lead", leadId, `Created lead ${v.name}`);
  });

  revalidatePath("/leads");
  redirect("/leads");
}

export async function updateLead(leadId: string, _prev: FormState<LeadEditValues>, formData: FormData): Promise<FormState<LeadEditValues>> {
  const me = await requireUser(); // signed-in staff member (any role)
  const keys = [...FIELDS, "status", "notes"] as const;
  const raw = Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")])) as Record<keyof LeadEditValues, string>;
  const parsed = leadEditSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<LeadEditValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;

  const before = db.select().from(schema.lead).where(eq(schema.lead.id, leadId)).get();
  if (!before) return { errors: { form: "This lead no longer exists." } };
  if (!isAllowedReferral(v.referralSource, before.referralSource)) return { errors: { referralSource: "Choose a source from the list." }, values: raw, attempt: Date.now() };

  const next = {
    ...splitName(v.name), additionalClientName: v.additionalClientName || null, contactPreference: v.contactPreference || null, email: v.email || null, phone: v.phone || null, caseType: v.caseType,
    referralSource: v.referralSource || null, referredBy: v.referredBy || null, status: v.status, notes: v.notes || null,
  };
  const changed = changedFields(before, next, {
    firstName: "name", lastName: "name", additionalClientName: "additional client", contactPreference: "best way to reach", email: "email", phone: "phone", caseType: "case type", referralSource: "source", referredBy: "referred by", status: "status", notes: "notes",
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
  const me = await requireUser(); // signed-in staff member (any role)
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
  const me = await requireUser(); // signed-in staff member (any role)
  const l = db.select().from(schema.lead).where(eq(schema.lead.id, leadId)).get();
  if (!l || !l.archivedAt) return;
  db.transaction((tx) => {
    tx.update(schema.lead).set({ archivedAt: null, archivedById: null, updatedAt: new Date() }).where(eq(schema.lead.id, leadId)).run();
    audit(tx, me, "restore", "lead", leadId, `Restored lead ${[l.firstName, l.lastName].filter(Boolean).join(" ")}`);
  });
  revalidatePath("/leads");
  revalidatePath("/archive");
}

export type ConvertState = { error?: string; attempt?: number };

// F037: a Qualified lead becomes an open matter in one click. Blocked by the conflict-check gate (F034/F036).
export async function convertLead(leadId: string, _prev: ConvertState, _fd: FormData): Promise<ConvertState> {
  const me = await requireUser();
  const l = db.select().from(schema.lead).where(eq(schema.lead.id, leadId)).get();
  if (!l || l.archivedAt) return { error: "This lead no longer exists.", attempt: Date.now() };
  if (l.convertedMatterId) return { error: "This lead was already converted.", attempt: Date.now() };
  if (l.status !== "Qualified") return { error: "Only a Qualified lead can be converted.", attempt: Date.now() };

  const check = latestLeadCheck(leadId);
  const gate = checkGate(check);
  if (!gate.ok || !check) return { error: gate.ok ? "Run a conflict check first" : gate.reason, attempt: Date.now() };

  // Responsible attorney: the person converting if they're an attorney/admin, otherwise the first attorney.
  const attorneyId = me.role === "paralegal"
    ? db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.role, "attorney")).orderBy(schema.user.name).get()?.id
    : me.id;
  if (!attorneyId) return { error: "No attorney is set up to take this matter.", attempt: Date.now() };

  const fullName = `${l.firstName} ${l.lastName}`.trim();
  const matterName = `${fullName} · ${CASE_TYPES[l.caseType]}`;
  const matterId = db.transaction((tx) => {
    const { matterId, number, stage } = insertMatter(tx, me, {
      name: matterName, caseType: l.caseType, attorneyId, description: l.notes,
      referralSource: l.referralSource, referredBy: l.referredBy, // one shared referral field (F122)
      client: { firstName: l.firstName, lastName: l.lastName, phone: l.phone, email: l.email, contactPreference: l.contactPreference }, // F128
      additionalClient: l.additionalClientName ? splitName(l.additionalClientName) : null, // F072: both clients carry over
      conflictCheckId: check.id,
      trigger: `Lead ${fullName} converted to a matter by ${me.name}`,
    });
    tx.update(schema.lead).set({ status: "Engaged", convertedMatterId: matterId, updatedAt: new Date() }).where(eq(schema.lead.id, leadId)).run();
    audit(tx, me, "create", "matter", matterId, `Converted lead ${fullName} to matter ${number} · ${matterName} in ${stage}`);
    audit(tx, me, "update", "lead", leadId, `Lead ${fullName} converted to ${number} · status Qualified → Engaged`);
    return matterId;
  });

  revalidatePath("/leads");
  revalidatePath("/matters");
  redirect(`/matters/${matterId}`);
}
