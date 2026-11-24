import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { PERSON_ROLES, type PersonRole } from "@/lib/domain";

const { contact, matter, matterClient, matterPerson, lead } = schema;

export type ConflictHit = {
  name: string;
  role: string;
  kind: "matter" | "lead";
  recordId: string;
  recordLabel: string;
  recordNumber: string | null;
  archived: boolean;
};

// Case-insensitive "contains" match on a person's full name or organization.
const fullName = sql<string>`trim(${contact.firstName} || ' ' || coalesce(${contact.lastName}, ''))`;

// Conflict search (F033): every matter or lead where the name appears, with the role it appears in.
// Archived records are included on purpose — a past matter can still create a conflict.
export function searchConflicts(query: string): ConflictHit[] {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length < 2) return [];
  const like = `%${q.toLowerCase().replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const nameMatch = sql`(lower(${fullName}) like ${like} escape '\\' or lower(coalesce(${contact.organization}, '')) like ${like} escape '\\')`;

  const asClient = db
    .select({ name: fullName, isPrimary: matterClient.isPrimary, id: matter.id, label: matter.name, number: matter.number, archivedAt: matter.archivedAt })
    .from(matterClient)
    .innerJoin(contact, eq(contact.id, matterClient.contactId))
    .innerJoin(matter, eq(matter.id, matterClient.matterId))
    .where(nameMatch)
    .all()
    .map((r): ConflictHit => ({
      name: r.name, role: r.isPrimary ? "Client" : "Client (additional)", kind: "matter",
      recordId: r.id, recordLabel: r.label, recordNumber: r.number, archived: !!r.archivedAt,
    }));

  const asRelated = db
    .select({ name: fullName, org: contact.organization, role: matterPerson.role, id: matter.id, label: matter.name, number: matter.number, archivedAt: matter.archivedAt })
    .from(matterPerson)
    .innerJoin(contact, eq(contact.id, matterPerson.contactId))
    .innerJoin(matter, eq(matter.id, matterPerson.matterId))
    .where(nameMatch)
    .all()
    .map((r): ConflictHit => ({
      name: r.org && r.org !== r.name ? `${r.name} · ${r.org}` : r.name,
      role: PERSON_ROLES[r.role as PersonRole], kind: "matter",
      recordId: r.id, recordLabel: r.label, recordNumber: r.number, archived: !!r.archivedAt,
    }));

  const leadName = sql<string>`trim(${lead.firstName} || ' ' || coalesce(${lead.lastName}, ''))`;
  const asLead = db
    .select({ name: leadName, id: lead.id, status: lead.status, archivedAt: lead.archivedAt })
    .from(lead)
    .where(sql`lower(${leadName}) like ${like} escape '\\'`)
    .all()
    .map((r): ConflictHit => ({
      name: r.name, role: `Lead (${r.status})`, kind: "lead",
      recordId: r.id, recordLabel: r.name, recordNumber: null, archived: !!r.archivedAt,
    }));

  return [...asClient, ...asRelated, ...asLead].sort(
    (a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name) || a.recordLabel.localeCompare(b.recordLabel),
  );
}
