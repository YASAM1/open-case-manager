import { desc, inArray } from "drizzle-orm";
import { db, schema } from "@/db";

// Latest audit rows with a link target for each record (F022).
export function listAuditLog(limit = 200) {
  const rows = db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.at), desc(schema.auditLog.id)).limit(limit).all();

  const matterIds = new Set(rows.filter((r) => r.entityType === "matter").map((r) => r.entityId));
  const linkIds = rows.filter((r) => r.entityType === "matter_person").map((r) => r.entityId);
  const leadIds = rows.filter((r) => r.entityType === "lead").map((r) => r.entityId);

  const matters = matterIds.size
    ? db.select({ id: schema.matter.id, number: schema.matter.number, name: schema.matter.name }).from(schema.matter).where(inArray(schema.matter.id, [...matterIds])).all()
    : [];
  const links = linkIds.length
    ? db.select({ id: schema.matterPerson.id, matterId: schema.matterPerson.matterId }).from(schema.matterPerson).where(inArray(schema.matterPerson.id, linkIds)).all()
    : [];
  const leads = leadIds.length
    ? db.select({ id: schema.lead.id, firstName: schema.lead.firstName, lastName: schema.lead.lastName }).from(schema.lead).where(inArray(schema.lead.id, leadIds)).all()
    : [];

  return rows.map((r) => {
    let record: { label: string; href: string | null } = { label: "—", href: null };
    if (r.entityType === "matter") {
      const m = matters.find((x) => x.id === r.entityId);
      record = m ? { label: `${m.number} · ${m.name}`, href: `/matters/${m.id}` } : { label: "Deleted matter", href: null };
    } else if (r.entityType === "lead") {
      const l = leads.find((x) => x.id === r.entityId);
      record = l ? { label: [l.firstName, l.lastName].filter(Boolean).join(" "), href: `/leads/${l.id}/edit` } : { label: "Deleted lead", href: null };
    } else if (r.entityType === "matter_person") {
      const link = links.find((x) => x.id === r.entityId);
      record = link ? { label: "Matter people", href: `/matters/${link.matterId}` } : { label: "Removed link", href: null };
    } else if (r.entityType === "contact") {
      record = { label: "Contact", href: null };
    } else if (r.entityType === "firm") {
      record = r.entityId === "legacy-tracker" ? { label: "Legacy tracker import", href: "/admin/import" } : { label: "All firm records", href: "/settings/data" };
    }
    return { ...r, record };
  });
}
