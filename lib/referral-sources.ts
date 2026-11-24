import { and, asc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { REFERRAL_SOURCES } from "@/lib/domain";

// The shared list (F122). Starts from the defaults the first time it's read on an empty database.
export function listReferralSources(includeArchived = false) {
  const count = db.select({ id: schema.referralSource.id }).from(schema.referralSource).limit(1).all().length;
  if (count === 0) {
    db.insert(schema.referralSource)
      .values(REFERRAL_SOURCES.map((label, i) => ({ id: crypto.randomUUID(), label, position: i })))
      .run();
  }
  return db.select().from(schema.referralSource)
    .where(includeArchived ? undefined : isNull(schema.referralSource.archivedAt))
    .orderBy(asc(schema.referralSource.position)).all();
}

export const referralLabels = () => listReferralSources().map((r) => r.label);

// Valid if blank, on the active list, or the value the record already has (so a renamed or
// archived source doesn't block saving an old record).
export function isAllowedReferral(value: string, current?: string | null) {
  if (!value || value === current) return true;
  return !!db.select({ id: schema.referralSource.id }).from(schema.referralSource)
    .where(and(eq(schema.referralSource.label, value), isNull(schema.referralSource.archivedAt))).get();
}
