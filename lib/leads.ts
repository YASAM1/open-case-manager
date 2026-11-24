import { desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";

const { lead } = schema;

// Open (not archived) leads, newest first.
export function listOpenLeads() {
  return db.select().from(lead).where(isNull(lead.archivedAt)).orderBy(desc(lead.createdAt)).all();
}

export function getLead(leadId: string) {
  return db.select().from(lead).where(eq(lead.id, leadId)).get();
}
