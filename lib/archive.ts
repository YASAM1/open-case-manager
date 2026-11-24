import { desc, eq, isNotNull } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db, schema } from "@/db";

const archivedBy = alias(schema.user, "archived_by");

export function listArchivedMatters() {
  return db
    .select({
      id: schema.matter.id, number: schema.matter.number, name: schema.matter.name, caseType: schema.matter.caseType,
      stage: schema.matter.stage, archivedAt: schema.matter.archivedAt, archivedBy: archivedBy.name,
    })
    .from(schema.matter)
    .leftJoin(archivedBy, eq(archivedBy.id, schema.matter.archivedById))
    .where(isNotNull(schema.matter.archivedAt))
    .orderBy(desc(schema.matter.archivedAt))
    .all();
}

export function listArchivedLeads() {
  return db
    .select({
      id: schema.lead.id, firstName: schema.lead.firstName, lastName: schema.lead.lastName, caseType: schema.lead.caseType,
      status: schema.lead.status, archivedAt: schema.lead.archivedAt, archivedBy: archivedBy.name,
    })
    .from(schema.lead)
    .leftJoin(archivedBy, eq(archivedBy.id, schema.lead.archivedById))
    .where(isNotNull(schema.lead.archivedAt))
    .orderBy(desc(schema.lead.archivedAt))
    .all();
}
