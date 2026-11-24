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
import { checkGate, getCheck } from "@/lib/conflict-checks";
import { insertMatter } from "@/lib/matter-create";
import { isAllowedReferral } from "@/lib/referral-sources";
import { findDuplicateMatter } from "@/lib/matters";
import {
  changedFields, fieldErrors, matterEditSchema, matterFormSchema, splitName,
  type FormState, type MatterEditValues, type MatterFormValues,
} from "@/lib/validation";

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
  if (!isAllowedReferral(v.referralSource)) return { errors: { referralSource: "Choose a referral source from the list." }, values: raw, attempt: Date.now() };

  // Look for a duplicate before inserting, so the new matter can never match itself.
  const createAnyway = formData.get("createAnyway") === "1";
  const dup = findDuplicateMatter(v.clientName, v.opposingParty);
  if (dup && !createAnyway) return { duplicate: dup, values: raw, attempt: Date.now() };

  // No matter opens without a recorded conflict check that covers every name entered (F034).
  const check = getCheck(String(formData.get("conflictCheckId") ?? ""));
  if (!check || check.leadId) return { errors: { form: "Run a conflict check first." }, values: raw, attempt: Date.now() };
  const gate = checkGate(check);
  if (!gate.ok) return { errors: { form: gate.reason }, values: raw, attempt: Date.now() };
  const searched = new Set(check.namesList.map((n) => n.toLowerCase()));
  const missing = [v.clientName, v.additionalClientName, v.opposingParty].filter((n): n is string => !!n && !searched.has(n.trim().replace(/\s+/g, " ").toLowerCase()));
  if (missing.length) {
    return { errors: { form: `The conflict check didn't include ${missing.join(", ")}. Run a new check with every name.` }, values: raw, attempt: Date.now() };
  }

  const matterId = db.transaction((tx) => {
    const { matterId, number, stage } = insertMatter(tx, me, {
      name: v.matterName, caseType: v.caseType, attorneyId: v.attorneyId,
      referralSource: v.referralSource, referredBy: v.referredBy,
      client: { ...splitName(v.clientName), phone: v.clientPhone, email: v.clientEmail },
      additionalClient: v.additionalClientName ? splitName(v.additionalClientName) : null,
      opposingParty: v.opposingParty, conflictCheckId: check.id,
      trigger: `New matter opened in ${STAGES[v.caseType][0]} by ${me.name}`,
    });
    audit(tx, me, "create", "matter", matterId, `Created matter ${number} · ${v.matterName} in ${stage} (conflict check ${check.decision === "cleared" ? "Cleared" : "approved"})`);
    if (dup && createAnyway) {
      audit(tx, me, "create_anyway", "matter", matterId,
        `Created ${number} despite possible duplicate ${dup.number} · ${dup.name} (same client and opposing party)`);
    }
    return matterId;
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
  if (!isAllowedReferral(v.referralSource, before.referralSource)) {
    return { errors: { referralSource: "Choose a referral source from the list." }, values: raw, attempt: Date.now() };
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
