"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import type { DraftContent } from "@/lib/ai/steps";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";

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
  revalidatePath(`/matters/${d.matterId}`);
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
  revalidatePath(`/matters/${d.matterId}`);
  return { ok: true };
}
