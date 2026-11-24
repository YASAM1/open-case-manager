import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";

// Demand/offer history in date order, plus the latest of each (F124).
export function getNegotiations(matterId: string) {
  const rows = db.select({ e: schema.negotiationEntry, by: schema.user.name })
    .from(schema.negotiationEntry)
    .innerJoin(schema.user, eq(schema.user.id, schema.negotiationEntry.createdById))
    .where(eq(schema.negotiationEntry.matterId, matterId))
    .orderBy(asc(schema.negotiationEntry.date), asc(schema.negotiationEntry.createdAt))
    .all()
    .map((r) => ({ ...r.e, createdByName: r.by }));
  const latest = (kind: "demand" | "offer") => [...rows].reverse().find((r) => r.kind === kind) ?? null;
  return { rows, latestDemand: latest("demand"), latestOffer: latest("offer") };
}
