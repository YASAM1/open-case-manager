"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { getCheck, parseNames, runSearch } from "@/lib/conflict-checks";
import { requireUser } from "@/lib/current-user";

export type CheckFormState = { error?: string; attempt?: number };

const recordSchema = z
  .object({
    names: z.string().max(1000),
    decision: z.enum(["cleared", "potential"], { message: "Choose Cleared or Potential conflict." }),
    note: z.string().trim().max(2000),
  })
  .refine((v) => v.decision === "cleared" || v.note.length > 0, { message: "Add a note explaining the potential conflict.", path: ["note"] });

// Record a conflict check: names searched, what was found, decision, note, who and when (F034/F035).
// leadId is set when the check is for converting a lead; otherwise it is for a new matter.
export async function recordConflictCheck(leadId: string | null, _prev: CheckFormState, fd: FormData): Promise<CheckFormState> {
  const me = await requireUser();
  const parsed = recordSchema.safeParse({ names: String(fd.get("names") ?? ""), decision: fd.get("decision") ?? undefined, note: String(fd.get("note") ?? "") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form.", attempt: Date.now() };
  const names = parseNames(parsed.data.names);
  if (names.length === 0) return { error: "Search at least one name first.", attempt: Date.now() };

  let leadLabel = "";
  if (leadId) {
    const l = db.select().from(schema.lead).where(eq(schema.lead.id, leadId)).get();
    if (!l || l.archivedAt || l.convertedMatterId) return { error: "This lead can't be converted.", attempt: Date.now() };
    leadLabel = `${l.firstName} ${l.lastName}`.trim();
  }

  // Re-run the search on the server so the record reflects what the database holds right now.
  const results = runSearch(names, leadId);
  const hits = results.flatMap((r) => r.hits.map((h) => ({ name: h.name, role: h.role, record: h.recordNumber ? `${h.recordNumber} · ${h.recordLabel}` : h.recordLabel })));
  const checkId = crypto.randomUUID();
  const { decision, note } = parsed.data;

  db.transaction((tx) => {
    tx.insert(schema.conflictCheck).values({
      id: checkId, leadId, names: JSON.stringify(names), hitCount: hits.length, hits: JSON.stringify(hits),
      decision, note: note || null, runById: me.id,
    }).run();
    const summary = `Conflict check ${decision === "cleared" ? "Cleared" : "Potential conflict"} · searched ${names.join(", ")} · ${hits.length} ${hits.length === 1 ? "match" : "matches"}${note ? ` · “${note}”` : ""}`;
    if (leadId) audit(tx, me, "create", "lead", leadId, `${summary} (converting ${leadLabel})`);
    else audit(tx, me, "create", "conflict_check", checkId, `${summary} (new matter)`);
  });

  if (leadId) {
    revalidatePath(`/leads/${leadId}/convert`);
    redirect(`/leads/${leadId}/convert`);
  }
  redirect(`/matters/new?check=${checkId}`);
}

const approveSchema = z.object({ note: z.string().trim().min(1, "Add a note explaining why it's OK to proceed.").max(2000) });

// F036: an attorney or admin approves a Potential conflict with a note.
export async function approveConflictCheck(checkId: string, _prev: CheckFormState, fd: FormData): Promise<CheckFormState> {
  const me = await requireUser(["attorney", "admin"]);
  const parsed = approveSchema.safeParse({ note: String(fd.get("approvalNote") ?? "") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, attempt: Date.now() };
  const c = getCheck(checkId);
  if (!c || c.decision !== "potential" || c.approvedAt || c.matterId) return { error: "This check doesn't need approval.", attempt: Date.now() };

  db.transaction((tx) => {
    tx.update(schema.conflictCheck)
      .set({ approvedById: me.id, approvedAt: new Date(), approvalNote: parsed.data.note, updatedAt: new Date() })
      .where(eq(schema.conflictCheck.id, checkId)).run();
    const summary = `Approved potential conflict (searched ${c.namesList.join(", ")}): “${parsed.data.note}”`;
    if (c.leadId) audit(tx, me, "update", "lead", c.leadId, summary);
    else audit(tx, me, "update", "conflict_check", checkId, summary);
  });
  if (c.leadId) {
    revalidatePath(`/leads/${c.leadId}/convert`);
    redirect(`/leads/${c.leadId}/convert`);
  }
  redirect(`/matters/new?check=${checkId}`);
}
