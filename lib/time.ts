import { and, desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";

export const hours = (tenths: number) => (tenths / 10).toFixed(1);
// Timer time rounds UP to the next tenth of an hour (6 minutes); anything under 6 minutes is 0.1 h.
export const tenthsFor = (ms: number) => Math.max(1, Math.ceil(ms / 360_000));

// The signed-in person's running timer, if any (F056).
export function getRunningTimer(userId: string) {
  return db
    .select({ id: schema.timeEntry.id, matterId: schema.timeEntry.matterId, startedAt: schema.timeEntry.startedAt, number: schema.matter.number })
    .from(schema.timeEntry)
    .innerJoin(schema.matter, eq(schema.matter.id, schema.timeEntry.matterId))
    .where(and(eq(schema.timeEntry.userId, userId), eq(schema.timeEntry.source, "timer"), isNull(schema.timeEntry.endedAt)))
    .get() ?? null;
}

// Finished time entries on a matter, newest first (running timers are not listed).
export function listMatterTime(matterId: string) {
  return db
    .select({ e: schema.timeEntry, who: schema.user.name, initials: schema.user.initials, color: schema.user.avatarColor, invoiceNumber: schema.invoice.number, invoiceStatus: schema.invoice.status })
    .from(schema.timeEntry)
    .innerJoin(schema.user, eq(schema.user.id, schema.timeEntry.userId))
    .leftJoin(schema.invoice, eq(schema.invoice.id, schema.timeEntry.invoiceId))
    .where(eq(schema.timeEntry.matterId, matterId))
    .orderBy(desc(schema.timeEntry.date), desc(schema.timeEntry.createdAt))
    .all()
    .filter((r) => !(r.e.source === "timer" && !r.e.endedAt));
}
