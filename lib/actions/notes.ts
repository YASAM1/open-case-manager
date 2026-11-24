"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";

export type NoteState = { ok?: boolean; error?: string; value?: string; attempt?: number };

const noteSchema = z.string().trim().min(1, "Write the note first.").max(5000, "Keep a note under 5,000 characters.");

// F046: add a note to a matter. Any signed-in staff member; not on archived matters. Audit-logged.
export async function addNote(matterId: string, _prev: NoteState, fd: FormData): Promise<NoteState> {
  const me = await requireUser();
  const raw = String(fd.get("body") ?? "");
  const parsed = noteSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, value: raw, attempt: Date.now() };
  const m = db.select({ id: schema.matter.id, number: schema.matter.number, archivedAt: schema.matter.archivedAt }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m) return { error: "This matter no longer exists.", attempt: Date.now() };
  if (m.archivedAt) return { error: "This matter is archived, so notes can't be added.", value: raw, attempt: Date.now() };

  const id = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(schema.note).values({ id, matterId, authorId: me.id, body: parsed.data }).run();
    audit(tx, me, "create", "note", id, `Added a note to ${m.number}`);
  });
  revalidatePath(`/matters/${matterId}`);
  return { ok: true, attempt: Date.now() };
}
