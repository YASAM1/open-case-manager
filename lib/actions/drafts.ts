"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import type { DraftContent } from "@/lib/ai/steps";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { clearSuggestions } from "@/lib/suggestions";
import { sanitizeDoc } from "@/lib/demand-letter/doc";

export type DraftResult = { ok: true } | { ok: false; error: string };

// Edited text -> outline: each "Heading · detail" line is a section; lines starting with "Check:" are checks.
function parseEdited(text: string): DraftContent | null {
  const sections: DraftContent["sections"] = [];
  const checks: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (/^check:/i.test(line)) { checks.push(line.replace(/^check:\s*/i, "")); continue; }
    const i = line.indexOf(" · ");
    sections.push(i === -1 ? { heading: line, detail: "" } : { heading: line.slice(0, i).trim(), detail: line.slice(i + 3).trim() });
  }
  return sections.length ? { sections, checks } : null;
}

const approveSchema = z.object({ draftId: z.string().min(1), edited: z.string().max(20000).nullable() });

// Approve (optionally with edits): the draft is attached to the matter and the decision is audit-logged (F031).
export async function approveDraft(draftId: string, edited: string | null): Promise<DraftResult> {
  const me = await requireUser();
  const input = approveSchema.safeParse({ draftId, edited });
  if (!input.success) return { ok: false, error: "That edit is too long." };

  const d = db.select().from(schema.aiDraft).where(eq(schema.aiDraft.id, draftId)).get();
  if (!d || d.status !== "needs_review") return { ok: false, error: "This draft is no longer waiting for review." };
  let content = d.content;
  if (edited !== null) {
    const parsed = parseEdited(edited);
    if (!parsed) return { ok: false, error: "The edited draft is empty. Add at least one line, or reject it." };
    content = JSON.stringify(parsed);
  }
  const m = db.select({ number: schema.matter.number }).from(schema.matter).where(eq(schema.matter.id, d.matterId)).get();

  db.transaction((tx) => {
    tx.update(schema.aiDraft)
      .set({ status: "approved", content, reviewedById: me.id, reviewedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(schema.aiDraft.id, draftId), eq(schema.aiDraft.status, "needs_review")))
      .run();
    audit(tx, me, "update", "matter", d.matterId, `Approved AI draft "${d.title}" for ${m?.number ?? "matter"}${edited !== null ? " (edited before approval)" : ""}`);
  });
  revalidatePath("/review");
  revalidatePath("/agents-people", "layout"); // F114 drill-in and the firm view counts
  revalidatePath(`/matters/${d.matterId}`);
  clearSuggestions();
  return { ok: true };
}

const rejectSchema = z.object({ draftId: z.string().min(1), note: z.string().trim().min(1, "Say briefly why it's rejected.").max(1000) });

export async function rejectDraft(draftId: string, note: string): Promise<DraftResult> {
  const me = await requireUser();
  const input = rejectSchema.safeParse({ draftId, note });
  if (!input.success) return { ok: false, error: input.error.issues[0]?.message ?? "Add a reason." };

  const d = db.select().from(schema.aiDraft).where(eq(schema.aiDraft.id, draftId)).get();
  if (!d || d.status !== "needs_review") return { ok: false, error: "This draft is no longer waiting for review." };
  const m = db.select({ number: schema.matter.number }).from(schema.matter).where(eq(schema.matter.id, d.matterId)).get();

  db.transaction((tx) => {
    tx.update(schema.aiDraft)
      .set({ status: "rejected", reviewedById: me.id, reviewedAt: new Date(), reviewNote: input.data.note, updatedAt: new Date() })
      .where(and(eq(schema.aiDraft.id, draftId), eq(schema.aiDraft.status, "needs_review")))
      .run();
    audit(tx, me, "update", "matter", d.matterId, `Rejected AI draft "${d.title}" for ${m?.number ?? "matter"}: ${input.data.note}`);
  });
  revalidatePath("/review");
  revalidatePath("/agents-people", "layout"); // F114 drill-in and the firm view counts
  revalidatePath(`/matters/${d.matterId}`);
  return { ok: true };
}

// ── Demand letter editing (in-app word-processor editor) ───────────────────────────────────────
// Who may change the letter: anyone signed in while it's a draft; once approved, attorneys and admins only.
function letterDraftFor(draftId: string, role: string): { ok: true; draft: typeof schema.aiDraft.$inferSelect } | { ok: false; error: string } {
  const d = db.select().from(schema.aiDraft).where(eq(schema.aiDraft.id, draftId)).get();
  if (!d || d.kind !== "demand_outline" || !d.content || !["needs_review", "approved"].includes(d.status)) return { ok: false, error: "This letter can't be edited." };
  if (d.status === "approved" && role === "paralegal") return { ok: false, error: "This letter is approved. Only an attorney or admin can change it." };
  return { ok: true, draft: d };
}

// Save the edited letter. The browser sends the editor's document; it's rebuilt from scratch on the server
// (sanitizeDoc) so only letter text and formatting are stored.
export async function saveLetter(draftId: string, docJson: string): Promise<DraftResult> {
  const me = await requireUser();
  if (typeof draftId !== "string" || !draftId) return { ok: false, error: "This letter can't be edited." };
  if (typeof docJson !== "string" || docJson.length > 1_000_000) return { ok: false, error: "The letter is too long." };
  let parsed: unknown;
  try { parsed = JSON.parse(docJson); } catch { return { ok: false, error: "The letter couldn't be read. Try again." }; }
  const clean = sanitizeDoc(parsed);
  if (!clean.ok) return clean;
  const found = letterDraftFor(draftId, me.role);
  if (!found.ok) return found;
  const d = found.draft;
  const body = JSON.stringify(clean.doc);
  if (body === d.letterDoc) return { ok: true };
  const m = db.select({ number: schema.matter.number }).from(schema.matter).where(eq(schema.matter.id, d.matterId)).get();

  db.transaction((tx) => {
    tx.update(schema.aiDraft).set({ letterDoc: body, letterEditedById: me.id, letterEditedAt: new Date(), updatedAt: new Date() }).where(eq(schema.aiDraft.id, draftId)).run();
    audit(tx, me, "update", "matter", d.matterId, `Edited the demand letter for ${m?.number ?? "matter"} ("${d.title}"${d.status === "approved" ? ", after approval" : ""})`);
  });
  revalidatePath(`/review/${draftId}`);
  revalidatePath(`/matters/${d.matterId}`);
  return { ok: true };
}

// Throw away the edits and go back to the letter generated from the AI draft and the matter.
export async function restoreGeneratedLetter(draftId: string): Promise<DraftResult> {
  const me = await requireUser();
  const found = letterDraftFor(draftId, me.role);
  if (!found.ok) return found;
  const d = found.draft;
  if (!d.letterDoc) return { ok: true };
  const m = db.select({ number: schema.matter.number }).from(schema.matter).where(eq(schema.matter.id, d.matterId)).get();
  db.transaction((tx) => {
    tx.update(schema.aiDraft).set({ letterDoc: null, letterEditedById: null, letterEditedAt: null, updatedAt: new Date() }).where(eq(schema.aiDraft.id, draftId)).run();
    audit(tx, me, "update", "matter", d.matterId, `Restored the generated demand letter for ${m?.number ?? "matter"} ("${d.title}"), discarding edits`);
  });
  revalidatePath(`/review/${draftId}`);
  return { ok: true };
}
