"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { forbidden } from "next/navigation";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { queueAiStep, runAiDraft } from "@/lib/ai/steps";
import { runStageAutomation } from "@/lib/automations";
import { requireUser } from "@/lib/current-user";
import { STAGES } from "@/lib/domain";
import { nextMatterNumber } from "@/lib/matter-number";
import { findDuplicateMatter } from "@/lib/matters";
import {
  changedFields, fieldErrors, matterEditSchema, matterFormSchema, splitName,
  type FormState, type MatterEditValues, type MatterFormValues,
} from "@/lib/validation";

const id = () => crypto.randomUUID();
const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time

export async function createMatter(
  _prev: FormState<MatterFormValues>,
  formData: FormData,
): Promise<FormState<MatterFormValues>> {
  const me = await requireUser(); // signed-in staff member (any role)
  const raw = Object.fromEntries(
    ["clientName", "additionalClientName", "clientPhone", "clientEmail", "matterName", "caseType", "opposingParty", "attorneyId", "referralSource", "referredBy"].map((k) => [k, String(formData.get(k) ?? "")]),
  ) as Record<keyof MatterFormValues, string>;

  const parsed = matterFormSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<MatterFormValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;

  const attorney = db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(and(eq(schema.user.id, v.attorneyId), inArray(schema.user.role, ["attorney", "admin"])))
    .get();
  if (!attorney) return { errors: { attorneyId: "Choose the responsible attorney." }, values: raw, attempt: Date.now() };

  // Look for a duplicate before inserting, so the new matter can never match itself.
  const createAnyway = formData.get("createAnyway") === "1";
  const dup = findDuplicateMatter(v.clientName, v.opposingParty);
  if (dup && !createAnyway) return { duplicate: dup, values: raw, attempt: Date.now() };

  const matterId = id();
  db.transaction((tx) => {
    const number = nextMatterNumber(tx, v.caseType);
    tx.insert(schema.matter).values({
      id: matterId, number, name: v.matterName, caseType: v.caseType, stage: STAGES[v.caseType][0],
      attorneyId: v.attorneyId, openedOn: today(),
      referralSource: v.referralSource || null, referredBy: v.referredBy || null,
    }).run();

    const clientId = id();
    tx.insert(schema.contact).values({ id: clientId, ...splitName(v.clientName), phone: v.clientPhone || null, email: v.clientEmail || null }).run();
    tx.insert(schema.matterClient).values({ matterId, contactId: clientId, isPrimary: true }).run();
    if (v.additionalClientName) {
      const secondId = id();
      tx.insert(schema.contact).values({ id: secondId, ...splitName(v.additionalClientName) }).run();
      tx.insert(schema.matterClient).values({ matterId, contactId: secondId, isPrimary: false }).run();
    }

    if (v.opposingParty) {
      const oppId = id();
      tx.insert(schema.contact).values({ id: oppId, firstName: v.opposingParty, lastName: "" }).run();
      tx.insert(schema.matterPerson).values({ id: id(), matterId, contactId: oppId, role: "opposing_party" }).run();
    }
    audit(tx, me, "create", "matter", matterId, `Created matter ${number} · ${v.matterName}`);
    runStageAutomation(tx, { id: matterId, caseType: v.caseType, attorneyId: v.attorneyId, paralegalId: null },
      STAGES[v.caseType][0], `New matter opened in ${STAGES[v.caseType][0]} by ${me.name}`);
    if (dup && createAnyway) {
      audit(tx, me, "create_anyway", "matter", matterId,
        `Created ${number} despite possible duplicate ${dup.number} · ${dup.name} (same client and opposing party)`);
    }
  });

  revalidatePath("/matters");
  redirect(`/matters/${matterId}`);
}

function isStaff(userId: string, roles: ("admin" | "attorney" | "paralegal")[]) {
  return !!db.select({ id: schema.user.id }).from(schema.user)
    .where(and(eq(schema.user.id, userId), inArray(schema.user.role, roles))).get();
}

export async function updateMatter(
  matterId: string,
  _prev: FormState<MatterEditValues>,
  formData: FormData,
): Promise<FormState<MatterEditValues>> {
  const me = await requireUser(); // signed-in staff member (any role)
  // Paralegals can't change billing rates (F021). The form hides the field; a forged one is refused.
  const canSetRate = me.role === "admin" || me.role === "attorney";
  if (!canSetRate && formData.has("hourlyRate")) forbidden();
  const raw = Object.fromEntries(
    ["matterName", "stage", "attorneyId", "paralegalId", "referralSource", "referredBy", "description", "hourlyRate"].map((k) => [k, String(formData.get(k) ?? "")]),
  ) as Record<keyof MatterEditValues, string>;
  const parsed = matterEditSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<MatterEditValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;

  if (!isStaff(v.attorneyId, ["attorney", "admin"])) return { errors: { attorneyId: "Choose the responsible attorney." }, values: raw, attempt: Date.now() };
  if (v.paralegalId && !isStaff(v.paralegalId, ["paralegal"])) return { errors: { paralegalId: "Choose a paralegal from the list." }, values: raw, attempt: Date.now() };

  const before = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!before) return { errors: { form: "This matter no longer exists." } };
  if (!STAGES[before.caseType].includes(v.stage)) {
    return { errors: { stage: "Choose a stage from the list." }, values: raw, attempt: Date.now() };
  }

  const next = {
    name: v.matterName, stage: v.stage, attorneyId: v.attorneyId, paralegalId: v.paralegalId || null,
    referralSource: v.referralSource || null, referredBy: v.referredBy || null, description: v.description || null,
    ...(canSetRate ? { hourlyRateCents: v.hourlyRate } : {}),
  };
  const changed = changedFields(before, next, {
    name: "name", stage: "stage", attorneyId: "attorney", paralegalId: "paralegal", referralSource: "referral source", referredBy: "referred by", description: "summary",
    hourlyRateCents: "hourly rate",
  }).map((f) => (f === "stage" ? `stage ${before.stage} → ${v.stage}` : f));

  if (changed.length) {
    const draftId = db.transaction((tx) => {
      tx.update(schema.matter).set({ ...next, updatedAt: new Date() }).where(eq(schema.matter.id, matterId)).run();
      audit(tx, me, "update", "matter", matterId, `Edited ${before.number}: ${changed.join(", ")}`);
      if (v.stage === before.stage) return null;
      runStageAutomation(tx, { ...before, ...next }, v.stage, `Stage changed to ${v.stage} on the edit form by ${me.name}`);
      return queueAiStep(tx, before, v.stage);
    });
    if (draftId) after(() => runAiDraft(draftId));
  }

  revalidatePath("/matters");
  revalidatePath(`/matters/${matterId}`);
  redirect(`/matters/${matterId}`);
}

export async function archiveMatter(matterId: string): Promise<void> {
  const me = await requireUser(); // signed-in staff member (any role)
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return;
  db.transaction((tx) => {
    tx.update(schema.matter).set({ archivedAt: new Date(), archivedById: me.id, updatedAt: new Date() }).where(eq(schema.matter.id, matterId)).run();
    audit(tx, me, "archive", "matter", matterId, `Archived ${m.number} · ${m.name}`);
  });
  revalidatePath("/matters");
  revalidatePath("/archive");
  redirect("/matters");
}

export async function restoreMatter(matterId: string): Promise<void> {
  const me = await requireUser(); // signed-in staff member (any role)
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || !m.archivedAt) return;
  db.transaction((tx) => {
    // Stage is untouched by archive/restore, so the matter returns to the stage it was in.
    tx.update(schema.matter).set({ archivedAt: null, archivedById: null, updatedAt: new Date() }).where(eq(schema.matter.id, matterId)).run();
    audit(tx, me, "restore", "matter", matterId, `Restored ${m.number} · ${m.name} (stage ${m.stage})`);
  });
  revalidatePath("/matters");
  revalidatePath("/archive");
}

// Kanban drag (F026): change a matter's stage. Returns an error message instead of throwing so the board can roll back.
export async function moveMatterStage(matterId: string, stage: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireUser(); // any signed-in staff member can move cards
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { ok: false, error: "This matter is no longer open." };
  if (!STAGES[m.caseType].includes(stage)) return { ok: false, error: "That stage doesn't belong to this case type." };
  if (m.stage === stage) return { ok: true };

  const draftId = db.transaction((tx) => {
    tx.update(schema.matter).set({ stage, updatedAt: new Date() }).where(eq(schema.matter.id, matterId)).run();
    audit(tx, me, "update", "matter", matterId, `Moved ${m.number} on the board: stage ${m.stage} → ${stage}`);
    runStageAutomation(tx, m, stage, `Moved to ${stage} on the board by ${me.name}`);
    return queueAiStep(tx, m, stage); // AI step (F030), drafted after the response is sent
  });
  if (draftId) after(() => runAiDraft(draftId));
  revalidatePath("/board");
  revalidatePath("/matters");
  revalidatePath(`/matters/${matterId}`);
  return { ok: true };
}
