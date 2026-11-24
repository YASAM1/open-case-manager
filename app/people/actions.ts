"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/current-user";
import { PERSON_ROLES } from "@/lib/domain";
import { fieldErrors, personSchema, splitName, type FormState, type PersonValues } from "@/lib/validation";

export type PersonFormState = FormState<PersonValues> & { ok?: number };
const FIELDS = ["name", "role", "organization", "email", "phone"] as const;

// Add a related person (new contact) to a matter with a role (F015).
export async function addMatterPerson(matterId: string, _prev: PersonFormState, formData: FormData): Promise<PersonFormState> {
  const me = await getCurrentUser(); // M2 replaces this with the signed-in session + role check
  const raw = Object.fromEntries(FIELDS.map((k) => [k, String(formData.get(k) ?? "")])) as Record<keyof PersonValues, string>;
  const parsed = personSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<PersonValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;

  const m = db.select({ id: schema.matter.id, number: schema.matter.number }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m) return { errors: { form: "This matter no longer exists." } };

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
