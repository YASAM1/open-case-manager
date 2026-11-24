"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/current-user";
import { STAGES } from "@/lib/domain";
import { nextMatterNumber } from "@/lib/matter-number";
import { fieldErrors, matterFormSchema, splitName, type FormState, type MatterFormValues } from "@/lib/validation";

const id = () => crypto.randomUUID();
const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time

export async function createMatter(
  _prev: FormState<MatterFormValues>,
  formData: FormData,
): Promise<FormState<MatterFormValues>> {
  const me = await getCurrentUser(); // M2 replaces this with the signed-in session + role check
  const raw = Object.fromEntries(
    ["clientName", "matterName", "caseType", "opposingParty", "attorneyId", "referralSource", "referredBy"].map((k) => [k, String(formData.get(k) ?? "")]),
  ) as Record<keyof MatterFormValues, string>;

  const parsed = matterFormSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<MatterFormValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;

  const attorney = db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(and(eq(schema.user.id, v.attorneyId), inArray(schema.user.role, ["attorney", "admin"])))
    .get();
  if (!attorney) return { errors: { attorneyId: "Choose the responsible attorney." }, values: raw, attempt: Date.now() };

  const matterId = id();
  db.transaction((tx) => {
    const number = nextMatterNumber(tx, v.caseType);
    tx.insert(schema.matter).values({
      id: matterId, number, name: v.matterName, caseType: v.caseType, stage: STAGES[v.caseType][0],
      attorneyId: v.attorneyId, openedOn: today(),
      referralSource: v.referralSource || null, referredBy: v.referredBy || null,
    }).run();

    const clientId = id();
    tx.insert(schema.contact).values({ id: clientId, ...splitName(v.clientName) }).run();
    tx.insert(schema.matterClient).values({ matterId, contactId: clientId, isPrimary: true }).run();

    if (v.opposingParty) {
      const oppId = id();
      tx.insert(schema.contact).values({ id: oppId, firstName: v.opposingParty, lastName: "" }).run();
      tx.insert(schema.matterPerson).values({ id: id(), matterId, contactId: oppId, role: "opposing_party" }).run();
    }
    audit(tx, me, "create", "matter", matterId, `Created matter ${number} · ${v.matterName}`);
  });

  revalidatePath("/matters");
  redirect(`/matters/${matterId}`);
}
