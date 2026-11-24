import { and, eq, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { CurrentUser } from "@/lib/current-user";
import { CASE_TYPES } from "@/lib/domain";
import { visibleLeads, visibleMatters } from "@/lib/visibility";

// Global search (F076). Same visibility as the list pages: open (not archived) matters and leads, and people on
// those matters. Every caller passes the signed-in user so permission rules live in one place (F078).
export type SearchHit = { type: "matter" | "lead" | "person"; id: string; title: string; sub: string; href: string; snippet?: string };
export type SearchGroups = { matters: SearchHit[]; leads: SearchHit[]; people: SearchHit[] };

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
const ci = (col: unknown, q: string) => sql`lower(${col}) like lower(${like(q)}) escape '\\'`;

export function searchRecords(qRaw: string, me: CurrentUser, limit = 8): SearchGroups {
  const q = qRaw.trim().replace(/\s+/g, " ").slice(0, 100);
  if (q.length < 2) return { matters: [], leads: [], people: [] };

  // Matters: name, number, or any client's name.
  const clientMatch = db.select({ matterId: schema.matterClient.matterId }).from(schema.matterClient)
    .innerJoin(schema.contact, eq(schema.contact.id, schema.matterClient.contactId))
    .where(or(ci(sql`${schema.contact.firstName} || ' ' || ${schema.contact.lastName}`, q), ci(schema.contact.lastName, q))).all().map((r) => r.matterId);
  const matters = db.select().from(schema.matter)
    .where(and(visibleMatters(me), or(ci(schema.matter.name, q), ci(schema.matter.number, q), clientMatch.length ? inArray(schema.matter.id, clientMatch) : sql`0`)))
    .limit(limit).all();

  const leads = db.select().from(schema.lead)
    .where(and(visibleLeads(me),
      or(ci(sql`${schema.lead.firstName} || ' ' || ${schema.lead.lastName}`, q), ci(schema.lead.additionalClientName, q))))
    .limit(limit).all();

  // People: contacts linked to an open matter (as client or related person).
  const people = db.select({ c: schema.contact, matterId: schema.matter.id, matterName: schema.matter.name, role: schema.matterPerson.role })
    .from(schema.contact)
    .leftJoin(schema.matterPerson, eq(schema.matterPerson.contactId, schema.contact.id))
    .leftJoin(schema.matterClient, eq(schema.matterClient.contactId, schema.contact.id))
    .innerJoin(schema.matter, sql`${schema.matter.id} = coalesce(${schema.matterPerson.matterId}, ${schema.matterClient.matterId})`)
    .where(and(visibleMatters(me), or(ci(sql`${schema.contact.firstName} || ' ' || ${schema.contact.lastName}`, q), ci(schema.contact.organization, q))))
    .limit(limit * 2).all();
  const seen = new Set<string>();

  return {
    matters: matters.map((m) => ({ type: "matter", id: m.id, title: m.name, sub: `${m.number} · ${CASE_TYPES[m.caseType]} · ${m.stage}`, href: `/matters/${m.id}` })),
    leads: leads.map((l) => ({
      type: "lead", id: l.id, title: [l.firstName, l.lastName].filter(Boolean).join(" ") + (l.additionalClientName ? ` & ${l.additionalClientName}` : ""),
      sub: `Lead · ${CASE_TYPES[l.caseType]} · ${l.status}${l.convertedMatterId ? " · converted to a matter" : ""}`, href: `/leads/${l.id}/edit`,
    })),
    people: people.filter((p) => !seen.has(p.c.id) && seen.add(p.c.id)).slice(0, limit).map((p) => ({
      type: "person", id: p.c.id, title: [p.c.firstName, p.c.lastName].filter(Boolean).join(" ") || p.c.organization || "—",
      sub: `${p.role ? p.role.replace(/_/g, " ") : "Client"}${p.c.organization ? ` · ${p.c.organization}` : ""} · ${p.matterName}`, href: `/matters/${p.matterId}`,
    })),
  };
}
