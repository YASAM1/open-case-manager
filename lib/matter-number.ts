import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { NUMBER_PREFIX, type CaseType } from "@/lib/domain";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Next matter number, e.g. PI-26-036 (F117). The counter only goes up, so numbers are never reused,
// even if a matter is archived or deleted. Call inside the transaction that inserts the matter.
export function nextMatterNumber(tx: Tx, caseType: CaseType, on = new Date()): string {
  const prefix = NUMBER_PREFIX[caseType];
  const year = on.getFullYear();
  const row = tx
    .insert(schema.matterNumberCounter)
    .values({ prefix, year, last: 1 })
    .onConflictDoUpdate({
      target: [schema.matterNumberCounter.prefix, schema.matterNumberCounter.year],
      set: { last: sql`${schema.matterNumberCounter.last} + 1` },
    })
    .returning({ last: schema.matterNumberCounter.last })
    .get();
  return `${prefix}-${String(year % 100).padStart(2, "0")}-${String(row.last).padStart(3, "0")}`;
}
