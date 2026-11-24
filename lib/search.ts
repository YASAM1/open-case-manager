import { and, eq, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { CurrentUser } from "@/lib/current-user";
import { CASE_TYPES } from "@/lib/domain";
import { visibleLeads, visibleMatters } from "@/lib/visibility";

// Global search (F076). Same visibility as the list pages: open (not archived) matters and leads, and people on
// those matters. Every caller passes the signed-in user so permission rules live in one place (F078).
export type SearchHit = { type: "matter" | "lead" | "person"; id: string; title: string; sub: string; href: string; snippet?: string; matter?: string };
export type SearchGroups = { matters: SearchHit[]; leads: SearchHit[]; people: SearchHit[] };

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
const ci = (col: unknown, q: string) => sql`lower(${col}) like lower(${like(q)}) escape '\\'`;

// A short excerpt around the first match (F129).
function snippet(text: string | null | undefined, q: string): string | undefined {
  if (!text) return undefined;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return undefined;
  let a = Math.max(0, i - 40), b = Math.min(text.length, i + q.length + 50);
  if (a > 0) { const sp = text.indexOf(" ", a); if (sp >= 0 && sp < i) a = sp + 1; } // start and end on whole words
  if (b < text.length) { const sp = text.lastIndexOf(" ", b); if (sp > i + q.length) b = sp; }
  return `${a > 0 ? "…" : ""}${text.slice(a, b).replace(/\s+/g, " ").trim()}${b < text.length ? "…" : ""}`;
}
// Phone numbers compare on digits only: "010-6604", "0106604" and "(555) 010-6604" all match.
const digitsOf = (col: unknown) => sql`replace(replace(replace(replace(replace(coalesce(${col}, ''), '(', ''), ')', ''), ' ', ''), '-', ''), '.', '')`;

export function searchRecords(qRaw: string, me: CurrentUser, limit = 8): SearchGroups {
  const q = qRaw.trim().replace(/\s+/g, " ").slice(0, 100);
  if (q.length < 2) return { matters: [], leads: [], people: [] };
  const digits = /^[\d\s()+.-]+$/.test(q) ? q.replace(/\D/g, "") : "";
  const phoneQ = digits.length >= 4 ? digits : null;

  // Matters: name, number, any client's name, or text in the matter's notes (F129, with a snippet).
  const clientMatch = db.select({ matterId: schema.matterClient.matterId }).from(schema.matterClient)
    .innerJoin(schema.contact, eq(schema.contact.id, schema.matterClient.contactId))
    .where(or(ci(sql`${schema.contact.firstName} || ' ' || ${schema.contact.lastName}`, q), ci(schema.contact.lastName, q))).all().map((r) => r.matterId);
  const noteHits = db.select({ matterId: schema.note.matterId, body: schema.note.body }).from(schema.note).where(ci(schema.note.body, q)).all();
  const noteSnippet = new Map<string, string>();
  for (const n of noteHits) if (!noteSnippet.has(n.matterId)) noteSnippet.set(n.matterId, `Note: ${snippet(n.body, q)}`);
  const matterIds = [...new Set([...clientMatch, ...noteSnippet.keys()])];
  const matters = db.select().from(schema.matter)
    .where(and(visibleMatters(me), or(ci(schema.matter.name, q), ci(schema.matter.number, q), matterIds.length ? inArray(schema.matter.id, matterIds) : sql`0`)))
    .limit(limit).all();

  // Leads: name, additional client, email, phone digits, or notes.
  const leads = db.select().from(schema.lead)
    .where(and(visibleLeads(me),
      or(ci(sql`${schema.lead.firstName} || ' ' || ${schema.lead.lastName}`, q), ci(schema.lead.additionalClientName, q), ci(schema.lead.email, q), ci(schema.lead.notes, q),
        ...(phoneQ ? [sql`${digitsOf(schema.lead.phone)} like ${`%${phoneQ}%`}`] : []))))
    .limit(limit).all();

  // People: contacts linked to an open matter, by name, organization, email or phone digits.
  const people = db.select({ c: schema.contact, matterId: schema.matter.id, matterName: schema.matter.name, role: schema.matterPerson.role })
    .from(schema.contact)
    .leftJoin(schema.matterPerson, eq(schema.matterPerson.contactId, schema.contact.id))
    .leftJoin(schema.matterClient, eq(schema.matterClient.contactId, schema.contact.id))
    .innerJoin(schema.matter, sql`${schema.matter.id} = coalesce(${schema.matterPerson.matterId}, ${schema.matterClient.matterId})`)
    .where(and(visibleMatters(me), or(
      ci(sql`${schema.contact.firstName} || ' ' || ${schema.contact.lastName}`, q), ci(schema.contact.organization, q), ci(schema.contact.email, q),
      ...(phoneQ ? [sql`${digitsOf(schema.contact.phone)} like ${`%${phoneQ}%`}`] : []),
    )))
    .limit(limit * 2).all();
  const seen = new Set<string>();
  const contactSnippet = (c: { email: string | null; phone: string | null }) =>
    phoneQ && c.phone && c.phone.replace(/\D/g, "").includes(phoneQ) ? `Phone: ${c.phone}` : c.email && c.email.toLowerCase().includes(q.toLowerCase()) ? `Email: ${c.email}` : undefined;

  return {
    matters: matters.map((m) => ({ type: "matter", id: m.id, title: m.name, sub: `${m.number} · ${CASE_TYPES[m.caseType]} · ${m.stage}`, href: `/matters/${m.id}`, snippet: noteSnippet.get(m.id) })),
    leads: leads.map((l) => ({
      type: "lead", id: l.id, title: [l.firstName, l.lastName].filter(Boolean).join(" ") + (l.additionalClientName ? ` & ${l.additionalClientName}` : ""),
      sub: `Lead · ${CASE_TYPES[l.caseType]} · ${l.status}${l.convertedMatterId ? " · converted to a matter" : ""}`, href: `/leads/${l.id}/edit`,
      snippet: contactSnippet(l) ?? (snippet(l.notes, q) ? `Notes: ${snippet(l.notes, q)}` : undefined),
    })),
    // One row per person per matter: someone on two matters (e.g. opposing counsel here, referrer there) shows twice.
    people: people.filter((p) => { const k = `${p.c.id}:${p.matterId}`; return !seen.has(k) && !!seen.add(k); }).slice(0, limit).map((p) => ({
      type: "person", id: `${p.c.id}:${p.matterId}`, matter: p.matterName, title: [p.c.firstName, p.c.lastName].filter(Boolean).join(" ") || p.c.organization || "—",
      sub: `${p.role ? p.role.replace(/_/g, " ") : "Client"}${p.c.organization ? ` · ${p.c.organization}` : ""} · ${p.matterName}`, href: `/matters/${p.matterId}`,
      snippet: contactSnippet(p.c),
    })),
  };
}
