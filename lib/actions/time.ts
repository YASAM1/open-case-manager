"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { getRunningTimer, hours, tenthsFor } from "@/lib/time";

export type TimeResult = { ok: true; entryId?: string } | { ok: false; error: string };

// F056: start a timer on a matter. One running timer per person.
export async function startTimer(matterId: string): Promise<TimeResult> {
  const me = await requireUser();
  const m = db.select({ number: schema.matter.number, archivedAt: schema.matter.archivedAt }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { ok: false, error: "Time can't be recorded on an archived matter." };
  const running = getRunningTimer(me.id);
  if (running) return { ok: false, error: running.matterId === matterId ? "The timer is already running." : `A timer is already running on ${running.number}. Stop it first.` };
  const id = crypto.randomUUID();
  const now = new Date();
  db.transaction((tx) => {
    tx.insert(schema.timeEntry).values({ id, matterId, userId: me.id, date: now.toLocaleDateString("en-CA"), source: "timer", startedAt: now }).run();
    audit(tx, me, "create", "time_entry", id, `Started a timer on ${m.number}`);
  });
  revalidatePath(`/matters/${matterId}`);
  return { ok: true, entryId: id };
}

// F056: stop the running timer; the elapsed time becomes the entry's hours (rounded up to 0.1 h).
export async function stopTimer(entryId: string): Promise<TimeResult> {
  const me = await requireUser();
  const e = db.select().from(schema.timeEntry)
    .where(and(eq(schema.timeEntry.id, entryId), eq(schema.timeEntry.userId, me.id), eq(schema.timeEntry.source, "timer"), isNull(schema.timeEntry.endedAt))).get();
  if (!e || !e.startedAt) return { ok: false, error: "That timer isn't running." };
  const m = db.select({ number: schema.matter.number }).from(schema.matter).where(eq(schema.matter.id, e.matterId)).get();
  const end = new Date();
  const tenths = tenthsFor(end.getTime() - e.startedAt.getTime());
  db.transaction((tx) => {
    tx.update(schema.timeEntry).set({ endedAt: end, tenths, updatedAt: end }).where(eq(schema.timeEntry.id, entryId)).run();
    audit(tx, me, "update", "time_entry", entryId, `Stopped the timer on ${m?.number ?? "matter"}: ${hours(tenths)} h`);
  });
  revalidatePath(`/matters/${e.matterId}`);
  return { ok: true, entryId };
}

const descSchema = z.string().trim().max(500, "Keep the description under 500 characters.");

// Edit the description of your own entry (others' entries are read-only).
export async function setTimeDescription(entryId: string, text: string): Promise<TimeResult> {
  const me = await requireUser();
  const parsed = descSchema.safeParse(text);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the description." };
  const e = db.select().from(schema.timeEntry).where(eq(schema.timeEntry.id, entryId)).get();
  if (!e || e.userId !== me.id) return { ok: false, error: "You can only edit your own time." };
  if (e.description === parsed.data) return { ok: true };
  db.transaction((tx) => {
    tx.update(schema.timeEntry).set({ description: parsed.data, updatedAt: new Date() }).where(eq(schema.timeEntry.id, entryId)).run();
    audit(tx, me, "update", "time_entry", entryId, `Described ${hours(e.tenths)} h on ${e.date}: "${parsed.data}"`);
  });
  revalidatePath(`/matters/${e.matterId}`);
  return { ok: true };
}
