"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { forbidden } from "next/navigation";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { queueAiStep, runAiDraft } from "@/lib/ai/steps";
import { runStageAutomation } from "@/lib/automations";
import { requireUser } from "@/lib/current-user";
import { CLOSED_STAGE, OUTCOMES, STAGES, type Outcome } from "@/lib/domain";
import { formatMoney } from "@/lib/format";
import { z } from "zod";
import { checkGate, getCheck } from "@/lib/conflict-checks";
import { insertMatter } from "@/lib/matter-create";
import { SOL_LABEL, suggestSol } from "@/lib/sol";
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
    ["clientName", "additionalClientName", "clientPhone", "clientEmail", "matterName", "caseType", "opposingParty", "incidentDate", "governmentDefendant", "attorneyId", "referralSource", "referredBy"].map((k) => [k, String(formData.get(k) ?? "")]),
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
      incidentDate: v.incidentDate, governmentDefendant: v.governmentDefendant,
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
  const FEE_KEYS = ["hourlyRate", "feeType", "contingencyPct", "contingencySuitPct", "flatFee"] as const;
  if (!canSetRate && FEE_KEYS.some((k) => formData.has(k))) forbidden();
  const raw = Object.fromEntries(
    ["matterName", "stage", "attorneyId", "paralegalId", "referralSource", "referredBy", "description", "incidentDate", "governmentDefendant", ...FEE_KEYS].map((k) => [k, String(formData.get(k) ?? "")]),
  ) as Record<keyof MatterEditValues, string>;
  const parsed = matterEditSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<MatterEditValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;

  // F127: the fee type decides which amounts are required; the others are cleared.
  let fee: Partial<typeof schema.matter.$inferInsert> = {};
  if (canSetRate) {
    const err = (field: keyof MatterEditValues, msg: string) => ({ errors: { [field]: msg }, values: raw, attempt: Date.now() }) as FormState<MatterEditValues>;
    const t = v.feeType || null;
    if ((t === "contingency") && v.contingencyPct == null) return err("contingencyPct", "Enter the contingency percentage.");
    if (t === "contingency" && v.contingencySuitPct != null && v.contingencySuitPct < v.contingencyPct!) return err("contingencySuitPct", "The suit-filed percentage can't be lower than the base percentage.");
    if ((t === "hourly" || t === "flat_hourly") && v.hourlyRate == null) return err("hourlyRate", "Enter the hourly rate.");
    if ((t === "flat" || t === "flat_hourly") && v.flatFee == null) return err("flatFee", "Enter the flat fee.");
    fee = {
      feeType: t,
      contingencyPct: t === "contingency" ? v.contingencyPct : null,
      contingencySuitPct: t === "contingency" ? v.contingencySuitPct : null,
      flatFeeCents: t === "flat" || t === "flat_hourly" ? v.flatFee : null,
      hourlyRateCents: t === "hourly" || t === "flat_hourly" ? v.hourlyRate : null,
    };
  }

  if (!isStaff(v.attorneyId, ["attorney", "admin"])) return { errors: { attorneyId: "Choose the responsible attorney." }, values: raw, attempt: Date.now() };
  if (v.paralegalId && !isStaff(v.paralegalId, ["paralegal"])) return { errors: { paralegalId: "Choose a paralegal from the list." }, values: raw, attempt: Date.now() };

  const before = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!before) return { errors: { form: "This matter no longer exists." } };
  if (!STAGES[before.caseType].includes(v.stage)) {
    return { errors: { stage: "Choose a stage from the list." }, values: raw, attempt: Date.now() };
  }
  if (v.stage === CLOSED_STAGE && before.stage !== CLOSED_STAGE) {
    return { errors: { stage: "Close a matter by dragging it to Closed on the board, so its outcome is recorded." }, values: raw, attempt: Date.now() };
  }
  if (!isAllowedReferral(v.referralSource, before.referralSource)) {
    return { errors: { referralSource: "Choose a referral source from the list." }, values: raw, attempt: Date.now() };
  }

  const next = {
    name: v.matterName, stage: v.stage, attorneyId: v.attorneyId, paralegalId: v.paralegalId || null,
    referralSource: v.referralSource || null, referredBy: v.referredBy || null, description: v.description || null,
    ...fee,
    incidentDate: v.incidentDate || null,
    governmentDefendant: v.governmentDefendant,
    // F125: a new incident date or defendant type re-suggests the SOL date, which then needs confirming again.
    ...(before.caseType === "pi" && ((v.incidentDate || null) !== before.incidentDate || v.governmentDefendant !== before.governmentDefendant)
      ? { solDate: suggestSol(v.incidentDate, v.governmentDefendant), solStatus: suggestSol(v.incidentDate, v.governmentDefendant) ? ("suggested" as const) : null, solConfirmedById: null, solConfirmedAt: null }
      : {}),
    // Reopening from the edit form clears the recorded outcome (F123).
    ...(before.stage === CLOSED_STAGE && v.stage !== CLOSED_STAGE ? { outcome: null, outcomeAmountCents: null, closedOn: null } : {}),
  };
  const changed = changedFields(before, next, {
    name: "name", stage: "stage", attorneyId: "attorney", paralegalId: "paralegal", referralSource: "referral source", referredBy: "referred by", description: "summary",
    hourlyRateCents: "hourly rate", feeType: "fee type", contingencyPct: "contingency %", contingencySuitPct: "suit-filed %", flatFeeCents: "flat fee", incidentDate: "incident date", governmentDefendant: "government defendant",
    solDate: "SOL date re-suggested", solStatus: "SOL date re-suggested", solConfirmedById: "SOL date re-suggested", solConfirmedAt: "SOL date re-suggested",
  }).filter((f, i, all) => all.indexOf(f) === i).map((f) => (f === "stage" ? `stage ${before.stage} → ${v.stage}` : f));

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
    const at = new Date();
    tx.update(schema.matter).set({ archivedAt: at, archivedById: me.id, updatedAt: at }).where(eq(schema.matter.id, matterId)).run();
    // Its documents are archived with it (F050): kept, listed and downloadable, but read-only.
    const docs = tx.update(schema.document).set({ archivedAt: at, updatedAt: at }).where(and(eq(schema.document.matterId, matterId), isNull(schema.document.archivedAt))).run().changes;
    audit(tx, me, "archive", "matter", matterId, `Archived ${m.number} · ${m.name}${docs ? ` and its ${docs} ${docs === 1 ? "document" : "documents"}` : ""}`);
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
    tx.update(schema.document).set({ archivedAt: null, updatedAt: new Date() }).where(eq(schema.document.matterId, matterId)).run();
    audit(tx, me, "restore", "matter", matterId, `Restored ${m.number} · ${m.name} (stage ${m.stage})`);
  });
  revalidatePath("/matters");
  revalidatePath("/archive");
}

// Kanban drag (F026): change a matter's stage. Returns an error message instead of throwing so the board can roll back.
export type ClosingInput = { outcome: string; amount: string; closedOn: string };

const closingSchema = z
  .object({
    outcome: z.enum(Object.keys(OUTCOMES) as [Outcome, ...Outcome[]], { message: "Choose an outcome." }),
    amount: z.string().trim().refine((v) => v === "" || /^\$?[\d,]{1,12}(\.\d{1,2})?$/.test(v), "Enter an amount like 85,000 or 85000.50."),
    closedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a closing date."),
  })
  .refine((v) => v.amount !== "" || v.outcome === "dismissed" || v.outcome === "withdrawn", { message: "Enter the amount (0 if none).", path: ["amount"] })
  .refine((v) => v.closedOn <= new Date().toLocaleDateString("en-CA"), { message: "The closing date can't be in the future.", path: ["closedOn"] });

export async function moveMatterStage(matterId: string, stage: string, closing?: ClosingInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireUser(); // any signed-in staff member can move cards
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { ok: false, error: "This matter is no longer open." };
  if (!STAGES[m.caseType].includes(stage)) return { ok: false, error: "That stage doesn't belong to this case type." };
  if (m.stage === stage) return { ok: true };

  // Closing requires an outcome (F123); moving out of Closed reopens and clears it.
  let outcomeFields: Partial<typeof schema.matter.$inferInsert> = {};
  let outcomeNote = "";
  if (stage === CLOSED_STAGE) {
    const p = closingSchema.safeParse(closing ?? {});
    if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Record the outcome to close this matter." };
    const cents = p.data.amount === "" ? null : Math.round(Number(p.data.amount.replace(/[$,]/g, "")) * 100);
    outcomeFields = { outcome: p.data.outcome, outcomeAmountCents: cents, closedOn: p.data.closedOn };
    outcomeNote = ` · outcome ${OUTCOMES[p.data.outcome]}${cents !== null ? ` ${formatMoney(cents)}` : ""}, closed ${p.data.closedOn}`;
  } else if (m.stage === CLOSED_STAGE) {
    outcomeFields = { outcome: null, outcomeAmountCents: null, closedOn: null };
    outcomeNote = " · reopened, outcome cleared";
  }

  const draftId = db.transaction((tx) => {
    tx.update(schema.matter).set({ stage, ...outcomeFields, updatedAt: new Date() }).where(eq(schema.matter.id, matterId)).run();
    audit(tx, me, "update", "matter", matterId, `Moved ${m.number} on the board: stage ${m.stage} → ${stage}${outcomeNote}`);
    runStageAutomation(tx, m, stage, `Moved to ${stage} on the board by ${me.name}`);
    return queueAiStep(tx, m, stage); // AI step (F030), drafted after the response is sent
  });
  if (draftId) after(() => runAiDraft(draftId));
  revalidatePath("/board");
  revalidatePath("/matters");
  revalidatePath(`/matters/${matterId}`);
  return { ok: true };
}

const solSchema = z.object({ solDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.").refine((v) => !Number.isNaN(Date.parse(v)), "Choose a valid date.") });

// F125: an attorney or admin confirms the suggested SOL date or sets a different one. Audit-logged, and kept as a key date.
export async function confirmSol(matterId: string, _prev: { error?: string; attempt?: number }, fd: FormData): Promise<{ error?: string; attempt?: number }> {
  const me = await requireUser(["attorney", "admin"]);
  const p = solSchema.safeParse({ solDate: String(fd.get("solDate") ?? "") });
  if (!p.success) return { error: p.error.issues[0]?.message, attempt: Date.now() };
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt || m.caseType !== "pi") return { error: "This matter can't take a statute date.", attempt: Date.now() };
  const suggested = suggestSol(m.incidentDate, m.governmentDefendant);
  const date = p.data.solDate;
  db.transaction((tx) => {
    tx.update(schema.matter).set({ solDate: date, solStatus: "confirmed", solConfirmedById: me.id, solConfirmedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.matter.id, matterId)).run();
    const key = tx.select().from(schema.keyDate).where(and(eq(schema.keyDate.matterId, matterId), eq(schema.keyDate.label, SOL_LABEL))).get();
    if (key) tx.update(schema.keyDate).set({ date, updatedAt: new Date() }).where(eq(schema.keyDate.id, key.id)).run();
    else tx.insert(schema.keyDate).values({ id: crypto.randomUUID(), matterId, label: SOL_LABEL, date }).run();
    audit(tx, me, "update", "matter", matterId, suggested && date !== suggested
      ? `Changed statute of limitations on ${m.number} to ${date} (suggested ${suggested})`
      : `Confirmed statute of limitations on ${m.number}: ${date}`);
  });
  revalidatePath(`/matters/${matterId}`);
  revalidatePath("/matters");
  revalidatePath("/board");
  return { attempt: Date.now() };
}
