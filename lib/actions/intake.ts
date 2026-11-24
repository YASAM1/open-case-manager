"use server";

import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, count, eq, gt } from "drizzle-orm";
import { headers } from "next/headers";
import { after } from "next/server";
import { analyzeSubmission } from "@/lib/ai/untrusted";
import { z } from "zod";
import { db, schema } from "@/db";
import { MAP_TARGETS, preferenceFromLabel, type FormField } from "@/lib/form-fields";
import { getPublicRequest } from "@/lib/form-requests";
import { getPublicForm } from "@/lib/forms";
import { normalizePhone } from "@/lib/phone";
import { isAllowedReferral } from "@/lib/referral-sources";
import { splitName } from "@/lib/validation";

export type IntakeState = { ok?: boolean; errors?: Record<string, string>; values?: Record<string, string>; attempt?: number };

// File limits for public uploads (F066; F071 adds rate limits).
const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Map([
  ["application/pdf", "pdf"], ["image/jpeg", "jpg"], ["image/png", "png"], ["image/heic", "heic"],
  ["application/msword", "doc"], ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"],
]);
const email = z.string().email();

// A per-process salt is used if INTAKE_IP_SALT is unset; the raw IP is never stored.
const salt = process.env.INTAKE_IP_SALT || randomBytes(16).toString("hex");
async function ipHash() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

// Rate limits (F071): 5 accepted submissions and 20 tries per minute per visitor (salted IP hash).
const WINDOW_MS = 60_000;
const MAX_SUBMISSIONS = 5;
const MAX_TRIES = 20;
const tries = new Map<string, number[]>();
const SLOW_DOWN = "Thanks — we've received several submissions from you in the last minute. Please try again shortly.";

function tooManyTries(hash: string) {
  const now = Date.now();
  const recent = (tries.get(hash) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  tries.set(hash, recent);
  return recent.length > MAX_TRIES;
}

function tooManySubmissions(hash: string) {
  const since = new Date(Date.now() - WINDOW_MS);
  const n = db.select({ n: count() }).from(schema.formSubmission)
    .where(and(eq(schema.formSubmission.ipHash, hash), gt(schema.formSubmission.createdAt, since))).get()?.n ?? 0;
  return n >= MAX_SUBMISSIONS;
}

function check(f: FormField, raw: string, referral: boolean): { value: string } | { error: string } {
  const v = raw.trim();
  if (!v) return f.required ? { error: `${f.label} is required.` } : { value: "" };
  switch (f.type) {
    case "text": return v.length > 200 ? { error: "Keep this to 200 characters." } : { value: v };
    case "textarea": return v.length > 4000 ? { error: "Keep this to 4,000 characters." } : { value: v };
    case "email": return v.length <= 254 && email.safeParse(v).success ? { value: v } : { error: "Enter an email like name@example.com." };
    case "phone": { const p = normalizePhone(v); return p ? { value: p } : { error: "Enter a 10-digit phone number, like (555) 010-1234." }; }
    case "date": return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && v >= "1900-01-01" && v <= "2100-12-31" ? { value: v } : { error: "Choose a valid date." };
    case "select":
      if (f.mapTo === "contactPreference") return preferenceFromLabel(v) ? { value: v } : { error: "Choose an option from the list." };
      if (referral) return isAllowedReferral(v) ? { value: v } : { error: "Choose an option from the list." };
      return (f.options ?? []).includes(v) ? { value: v } : { error: "Choose an option from the list." };
    default: return { value: "" };
  }
}

type Answer = { fieldId: string; label: string; type: string; mapTo: string | null; value: string };
type StoredFile = { fieldId: string; name: string; stored: string; size: number; type: string };
type PublicForm = NonNullable<ReturnType<typeof getPublicForm>>;

// Shared by every public form (F066 intake link, F067+ form requests): rate limits, honeypot, field checks,
// file limits, then private file storage. Returns either a state to send straight back, or the clean answers.
async function readSubmission(form: PublicForm, fd: FormData): Promise<
  { done: IntakeState } | { answers: Answer[]; stored: StoredFile[]; submissionId: string; hash: string }
> {
  const hash = await ipHash();
  if (tooManyTries(hash) || tooManySubmissions(hash)) {
    // Keep what they typed so nothing is lost when they try again.
    const kept = Object.fromEntries(form.fieldList.filter((f) => f.type !== "file").map((f) => [f.id, String(fd.get(f.id) ?? "").slice(0, 5000)]));
    return { done: { errors: { form: SLOW_DOWN }, values: kept, attempt: Date.now() } };
  }
  // Honeypot: people never see this field; bots that fill it get a normal-looking success and nothing is saved.
  if (String(fd.get("company_website") ?? "") !== "") return { done: { ok: true, attempt: Date.now() } };

  const errors: Record<string, string> = {};
  const values: Record<string, string> = {};
  const answers: Answer[] = [];
  const uploads: { fieldId: string; file: File; ext: string }[] = [];

  for (const f of form.fieldList) {
    if (f.type === "file") {
      const files = fd.getAll(f.id).filter((x): x is File => x instanceof File && x.size > 0);
      if (f.required && files.length === 0) errors[f.id] = `${f.label} is required.`;
      for (const file of files) {
        const ext = ALLOWED.get(file.type);
        if (!ext) { errors[f.id] = "Upload PDF, JPG, PNG, HEIC or Word files only."; break; }
        if (file.size > MAX_FILE_BYTES) { errors[f.id] = "Each file must be 5 MB or smaller."; break; }
        uploads.push({ fieldId: f.id, file, ext });
      }
      continue;
    }
    const raw = String(fd.get(f.id) ?? "").slice(0, 5000);
    values[f.id] = raw;
    const r = check(f, raw, f.mapTo === "referralSource");
    if ("error" in r) errors[f.id] = r.error;
    else answers.push({ fieldId: f.id, label: f.label, type: f.type, mapTo: f.mapTo ?? null, value: r.value });
  }
  if (uploads.length > MAX_FILES) errors.form = `Attach up to ${MAX_FILES} files.`;
  if (Object.keys(errors).length) return { done: { errors, values, attempt: Date.now() } };

  const submissionId = crypto.randomUUID();
  // Store files privately: uploads/intake/<submission>/<random>.<ext> (never served without auth).
  const stored: StoredFile[] = [];
  if (uploads.length) {
    const dir = path.join(process.cwd(), "uploads", "intake", submissionId);
    await mkdir(dir, { recursive: true });
    for (const u of uploads) {
      const name = `${randomBytes(12).toString("hex")}.${u.ext}`;
      await writeFile(path.join(dir, name), Buffer.from(await u.file.arrayBuffer()));
      stored.push({ fieldId: u.fieldId, name: u.file.name.slice(0, 120), stored: `intake/${submissionId}/${name}`, size: u.file.size, type: u.file.type });
    }
  }
  return { answers, stored, submissionId, hash };
}

// F066: public submission → validated answers → new lead (channel "web_form"). No email or SMS is sent.
export async function submitIntake(token: string, _prev: IntakeState, fd: FormData): Promise<IntakeState> {
  const form = getPublicForm(token);
  if (!form) return { errors: { form: "This form is no longer available." }, attempt: Date.now() };
  const read = await readSubmission(form, fd);
  if ("done" in read) return read.done;
  const { answers, stored, submissionId, hash } = read;

  const mapped = (t: keyof typeof MAP_TARGETS) => answers.find((a) => a.mapTo === t)?.value || "";
  const fullName = mapped("clientName") || "Web form submission";

  // Facts that live on a matter (incident date, opposing party, …) and unmapped answers go into the notes, labelled.
  const labelOf = (t: keyof typeof MAP_TARGETS) => MAP_TARGETS[t].label;
  const noteLines = [
    `Web form: ${form.title}`,
    ...(["incidentDate", "opposingParty", "description"] as const).filter((t) => mapped(t)).map((t) => `${labelOf(t)}: ${mapped(t)}`),
    ...answers.filter((a) => !a.mapTo && a.value).map((a) => `${a.label}: ${a.value}`),
    ...(stored.length ? [`Files attached: ${stored.length}`] : []),
  ];
  const leadId = crypto.randomUUID();

  db.transaction((tx) => {
    tx.insert(schema.lead).values({
      id: leadId, ...splitName(fullName), additionalClientName: mapped("additionalClientName") || null, contactPreference: preferenceFromLabel(mapped("contactPreference")), email: mapped("email") || null, phone: mapped("phone") || null,
      caseType: form.caseType, referralSource: mapped("referralSource") || null, referredBy: mapped("referredBy") || null,
      status: "New", channel: "web_form", notes: noteLines.join("\n").slice(0, 2000),
    }).run();
    tx.insert(schema.formSubmission).values({
      id: submissionId, formId: form.id, leadId, answers: JSON.stringify(answers), files: JSON.stringify(stored), ipHash: hash,
    }).run();
    tx.insert(schema.auditLog).values({
      userId: null, userName: "Public form", action: "create", entityType: "lead", entityId: leadId,
      summary: `Web form “${form.title}” created lead ${fullName}${stored.length ? ` with ${stored.length} file(s)` : ""}`,
    }).run();
  });
  // F116: after the response is sent, the AI summarizes the answers and flags any instructions aimed at it.
  after(() => analyzeSubmission(submissionId));

  return { ok: true, attempt: Date.now() };
}

// F067/F070: a client answers a form request. The answers are saved on the request's lead or matter (no new lead),
// the request is marked Completed, and empty fields on that record are filled in.
export async function submitRequest(token: string, _prev: IntakeState, fd: FormData): Promise<IntakeState> {
  const found = getPublicRequest(token);
  if (!found) return { errors: { form: "This link is no longer available." }, attempt: Date.now() };
  const { request, form } = found;
  if (request.submissionId) return { errors: { form: "These answers were already sent. Thank you." }, attempt: Date.now() };
  const read = await readSubmission(form, fd);
  if ("done" in read) return read.done;
  const { answers, stored, submissionId, hash } = read;
  const m = request.matterId ? db.select({ number: schema.matter.number }).from(schema.matter).where(eq(schema.matter.id, request.matterId)).get() : null;

  db.transaction((tx) => {
    tx.insert(schema.formSubmission).values({
      id: submissionId, formId: form.id, matterId: request.matterId, leadId: request.leadId, requestId: request.id,
      answers: JSON.stringify(answers), files: JSON.stringify(stored), ipHash: hash,
    }).run();
    const now = new Date();
    // F070: the request is Completed, and the answers fill gaps on the linked record (never overwrite).
    tx.update(schema.formRequest).set({
      submissionId, status: "completed", completedAt: now, draft: null,
      openedAt: request.openedAt ?? now, startedAt: request.startedAt ?? now, updatedAt: now,
    }).where(eq(schema.formRequest.id, request.id)).run();
    const val = (t: keyof typeof MAP_TARGETS) => answers.find((a) => a.mapTo === t)?.value || "";
    const filled: string[] = [];
    if (request.leadId) {
      const l = tx.select().from(schema.lead).where(eq(schema.lead.id, request.leadId)).get();
      if (l) {
        const set: Partial<typeof schema.lead.$inferInsert> = {};
        if (!l.email && val("email")) { set.email = val("email"); filled.push("email"); }
        if (!l.phone && val("phone")) { set.phone = val("phone"); filled.push("phone"); }
        if (!l.referralSource && val("referralSource")) { set.referralSource = val("referralSource"); filled.push("source"); }
        if (!l.referredBy && val("referredBy")) { set.referredBy = val("referredBy"); filled.push("referred by"); }
        if (!l.contactPreference && preferenceFromLabel(val("contactPreference"))) { set.contactPreference = preferenceFromLabel(val("contactPreference")); filled.push("best way to reach"); }
        if (!l.additionalClientName && val("additionalClientName")) { set.additionalClientName = val("additionalClientName"); filled.push("additional client"); }
        if (Object.keys(set).length) tx.update(schema.lead).set({ ...set, updatedAt: now }).where(eq(schema.lead.id, l.id)).run();
      }
    }
    if (request.matterId) {
      const mm = tx.select().from(schema.matter).where(eq(schema.matter.id, request.matterId)).get();
      if (mm && !mm.incidentDate && val("incidentDate")) {
        tx.update(schema.matter).set({ incidentDate: val("incidentDate"), updatedAt: now }).where(eq(schema.matter.id, mm.id)).run();
        filled.push("incident date");
      }
      // F072: a second client named on the form joins a matter that has only one client.
      const existing = tx.select({ n: count() }).from(schema.matterClient).where(eq(schema.matterClient.matterId, request.matterId)).get()?.n ?? 0;
      if (existing === 1 && val("additionalClientName")) {
        const cid = crypto.randomUUID();
        tx.insert(schema.contact).values({ id: cid, ...splitName(val("additionalClientName")) }).run();
        tx.insert(schema.matterClient).values({ matterId: request.matterId, contactId: cid, isPrimary: false }).run();
        filled.push("additional client");
      }
      const primary = tx.select({ id: schema.contact.id, email: schema.contact.email, phone: schema.contact.phone, contactPreference: schema.contact.contactPreference })
        .from(schema.matterClient).innerJoin(schema.contact, eq(schema.contact.id, schema.matterClient.contactId))
        .where(and(eq(schema.matterClient.matterId, request.matterId), eq(schema.matterClient.isPrimary, true))).get();
      if (primary) {
        const set: Partial<typeof schema.contact.$inferInsert> = {};
        if (!primary.email && val("email")) { set.email = val("email"); filled.push("client email"); }
        if (!primary.phone && val("phone")) { set.phone = val("phone"); filled.push("client phone"); }
        if (!primary.contactPreference && preferenceFromLabel(val("contactPreference"))) { set.contactPreference = preferenceFromLabel(val("contactPreference")); filled.push("best way to reach"); }
        if (Object.keys(set).length) tx.update(schema.contact).set(set).where(eq(schema.contact.id, primary.id)).run();
      }
    }
    tx.insert(schema.auditLog).values({
      userId: null, userName: "Public form", action: "create", entityType: request.leadId ? "lead" : "form_request", entityId: request.leadId ?? request.id,
      summary: `Client completed “${form.title}”${m ? ` for ${m.number}` : ""}${stored.length ? ` with ${stored.length} file(s)` : ""}${filled.length ? `; filled ${filled.join(", ")}` : ""}`,
    }).run();
  });
  after(() => analyzeSubmission(submissionId)); // F116: summarize + flag, display only
  return { ok: true, attempt: Date.now() };
}
