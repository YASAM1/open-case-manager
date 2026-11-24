"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/current-user";
import { fieldErrors, leadFormSchema, splitName, type FormState, type LeadFormValues } from "@/lib/validation";

const FIELDS = ["name", "email", "phone", "caseType", "referralSource"] as const;

export async function createLead(_prev: FormState<LeadFormValues>, formData: FormData): Promise<FormState<LeadFormValues>> {
  const me = await getCurrentUser(); // M2 replaces this with the signed-in session + role check
  const raw = Object.fromEntries(FIELDS.map((k) => [k, String(formData.get(k) ?? "")])) as Record<keyof LeadFormValues, string>;
  const parsed = leadFormSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors<LeadFormValues>(parsed.error), values: raw, attempt: Date.now() };
  const v = parsed.data;

  const leadId = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(schema.lead).values({
      id: leadId, ...splitName(v.name), email: v.email || null, phone: v.phone || null,
      caseType: v.caseType, referralSource: v.referralSource || null, status: "New",
    }).run();
    audit(tx, me, "create", "lead", leadId, `Created lead ${v.name}`);
  });

  revalidatePath("/leads");
  redirect("/leads");
}
