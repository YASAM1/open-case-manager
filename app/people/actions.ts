"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/current-user";
import { PERSON_ROLES } from "@/lib/domain";
import { fieldErrors, personLinkSchema, personSchema, splitName, type FormState, type PersonValues } from "@/lib/validation";

export type PersonFormState = FormState<PersonValues> & { ok?: number };
const FIELDS = ["name", "role", "organization", "email", "phone"] as const;

const personLabel = (c: { firstName: string; lastName: string | null }) => [c.firstName, c.lastName].filter(Boolean).join(" ");

// Add a related person to a matter with a role: a new contact (F015) or someone already on file (F017).
export async function addMatterPerson(matterId: string, _prev: PersonFormState, formData: FormData): Promise<PersonFormState> {
  const me = await getCurrentUser(); // M2 replaces this with the signed-in session + role check
  const m = db.select({ id: schema.matter.id, number: schema.matter.number }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m) return { errors: { form: "This matter no longer exists." } };

  if (formData.get("mode") === "existing") {
    const raw = { existingContactId: String(formData.get("existingContactId") ?? ""), role: String(formData.get("role") ?? "") };
    const parsed = personLinkSchema.safeParse(raw);
    if (!parsed.success) {
      const errs = fieldErrors<{ existingContactId: string; role: string }>(parsed.error) ?? {};
      return { errors: { name: errs.existingContactId, role: errs.role }, values: { role: raw.role }, attempt: Date.now() };
    }
    const c = db.select().from(schema.contact).where(eq(schema.contact.id, parsed.data.existingContactId)).get();
    if (!c) return { errors: { name: "That person is no longer on file." }, attempt: Date.now() };
    const dup = db.select({ id: schema.matterPerson.id }).from(schema.matterPerson)
      .where(and(eq(schema.matterPerson.matterId, matterId), eq(schema.matterPerson.contactId, c.id), eq(schema.matterPerson.role, parsed.data.role))).get();
    if (dup) return { errors: { form: `${personLabel(c)} is already on this matter as ${PERSON_ROLES[parsed.data.role]}.` }, attempt: Date.now() };

    db.transaction((tx) => {
      const linkId = crypto.randomUUID();
      tx.insert(schema.matterPerson).values({ id: linkId, matterId, contactId: c.id, role: parsed.data.role }).run();
      audit(tx, me, "create", "matter_person", linkId, `Added ${personLabel(c)} as ${PERSON_ROLES[parsed.data.role]} on ${m.number}`);
    });
    revalidatePath(`/matters/${matterId}`);
    return { ok: Date.now() };
  }

  const raw = Object.fromEntries(FIELDS.map((k) => [k, String(formData.get(k) ?? "")])) as Record<keyof PersonValues, string>;
  const parsed = personSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<PersonValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;

  db.transaction((tx) => {
    const contactId = crypto.randomUUID();
    tx.insert(schema.contact).values({
      id: contactId, ...splitName(v.name), organization: v.organization || null, email: v.email || null, phone: v.phone || null,
    }).run();
    const linkId = crypto.randomUUID();
    tx.insert(schema.matterPerson).values({ id: linkId, matterId, contactId, role: v.role }).run();
    audit(tx, me, "create", "matter_person", linkId, `Added ${v.name} as ${PERSON_ROLES[v.role]} on ${m.number}`);
  });

  revalidatePath(`/matters/${matterId}`);
  return { ok: Date.now() };
}

// Edit a related person. Contact details are shared, so they change on every matter (F017).
export async function updateMatterPerson(linkId: string, _prev: PersonFormState, formData: FormData): Promise<PersonFormState> {
  const me = await getCurrentUser(); // M2 replaces this with the signed-in session + role check
  const raw = Object.fromEntries(FIELDS.map((k) => [k, String(formData.get(k) ?? "")])) as Record<keyof PersonValues, string>;
  const parsed = personSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<PersonValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;

  const link = db.select().from(schema.matterPerson).where(eq(schema.matterPerson.id, linkId)).get();
  if (!link) return { errors: { form: "This person is no longer on the matter." } };

  db.transaction((tx) => {
    tx.update(schema.contact).set({
      ...splitName(v.name), organization: v.organization || null, email: v.email || null, phone: v.phone || null, updatedAt: new Date(),
    }).where(eq(schema.contact.id, link.contactId)).run();
    tx.update(schema.matterPerson).set({ role: v.role, updatedAt: new Date() }).where(eq(schema.matterPerson.id, linkId)).run();
    audit(tx, me, "update", "contact", link.contactId, `Edited ${v.name} (${PERSON_ROLES[v.role]})`);
  });

  revalidatePath("/matters", "layout");
  return { ok: Date.now() };
}

// Remove a person from one matter. The contact and their other matters are untouched (F017).
export async function removeMatterPerson(linkId: string): Promise<void> {
  const me = await getCurrentUser(); // M2 replaces this with the signed-in session + role check
  const row = db
    .select({ matterId: schema.matterPerson.matterId, role: schema.matterPerson.role, firstName: schema.contact.firstName, lastName: schema.contact.lastName, number: schema.matter.number })
    .from(schema.matterPerson)
    .innerJoin(schema.contact, eq(schema.contact.id, schema.matterPerson.contactId))
    .innerJoin(schema.matter, eq(schema.matter.id, schema.matterPerson.matterId))
    .where(eq(schema.matterPerson.id, linkId))
    .get();
  if (!row) return;
  db.transaction((tx) => {
    tx.delete(schema.matterPerson).where(eq(schema.matterPerson.id, linkId)).run();
    audit(tx, me, "delete", "matter_person", linkId, `Removed ${personLabel(row)} (${PERSON_ROLES[row.role]}) from ${row.number}`);
  });
  revalidatePath(`/matters/${row.matterId}`);
}
