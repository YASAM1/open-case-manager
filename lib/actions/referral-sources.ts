"use server";

import { and, eq, isNull, max, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";

export type SourceState = { error?: string; attempt?: number; ok?: boolean };

const label = z.string().trim().min(2, "Name must be at least 2 characters.").max(60, "Name must be 60 characters or fewer.");

function taken(text: string, exceptId?: string) {
  return !!db.select({ id: schema.referralSource.id }).from(schema.referralSource)
    .where(and(eq(schema.referralSource.label, text), exceptId ? ne(schema.referralSource.id, exceptId) : undefined)).get();
}

// F122: admins add to the one shared list.
export async function addReferralSource(_prev: SourceState, fd: FormData): Promise<SourceState> {
  const me = await requireUser(["admin"]);
  const p = label.safeParse(String(fd.get("label") ?? ""));
  if (!p.success) return { error: p.error.issues[0]?.message, attempt: Date.now() };
  if (taken(p.data)) return { error: `“${p.data}” is already on the list (it may be archived).`, attempt: Date.now() };
  const pos = (db.select({ n: max(schema.referralSource.position) }).from(schema.referralSource).get()?.n ?? -1) + 1;
  const id = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(schema.referralSource).values({ id, label: p.data, position: pos }).run();
    audit(tx, me, "create", "referral_source", id, `Added referral source “${p.data}”`);
  });
  revalidatePath("/settings/referral-sources");
  return { ok: true, attempt: Date.now() };
}

// Rename keeps the list shared: leads and matters using the old name move to the new one.
export async function renameReferralSource(id: string, _prev: SourceState, fd: FormData): Promise<SourceState> {
  const me = await requireUser(["admin"]);
  const p = label.safeParse(String(fd.get("label") ?? ""));
  if (!p.success) return { error: p.error.issues[0]?.message, attempt: Date.now() };
  const row = db.select().from(schema.referralSource).where(eq(schema.referralSource.id, id)).get();
  if (!row) return { error: "That source no longer exists.", attempt: Date.now() };
  if (row.label === p.data) return { ok: true, attempt: Date.now() };
  if (taken(p.data, id)) return { error: `“${p.data}” is already on the list.`, attempt: Date.now() };
  db.transaction((tx) => {
    tx.update(schema.referralSource).set({ label: p.data, updatedAt: new Date() }).where(eq(schema.referralSource.id, id)).run();
    const leads = tx.update(schema.lead).set({ referralSource: p.data }).where(eq(schema.lead.referralSource, row.label)).run().changes;
    const matters = tx.update(schema.matter).set({ referralSource: p.data }).where(eq(schema.matter.referralSource, row.label)).run().changes;
    audit(tx, me, "update", "referral_source", id, `Renamed referral source “${row.label}” → “${p.data}” (${leads} leads, ${matters} matters updated)`);
  });
  revalidatePath("/settings/referral-sources");
  return { ok: true, attempt: Date.now() };
}

// Archive, don't delete: hidden from dropdowns; existing records keep their value.
export async function setReferralSourceArchived(id: string, archived: boolean): Promise<void> {
  const me = await requireUser(["admin"]);
  const row = db.select().from(schema.referralSource).where(eq(schema.referralSource.id, id)).get();
  if (!row || !!row.archivedAt === archived) return;
  db.transaction((tx) => {
    tx.update(schema.referralSource).set({ archivedAt: archived ? new Date() : null, updatedAt: new Date() })
      .where(and(eq(schema.referralSource.id, id), archived ? isNull(schema.referralSource.archivedAt) : undefined)).run();
    audit(tx, me, archived ? "archive" : "restore", "referral_source", id, `${archived ? "Archived" : "Restored"} referral source “${row.label}”`);
  });
  revalidatePath("/settings/referral-sources");
}
