"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { formatDate, formatMoney } from "@/lib/format";

export type NegotiationState = { errors?: Partial<Record<"kind" | "amount" | "date" | "party" | "note" | "form", string>>; values?: Record<string, string>; ok?: boolean; attempt?: number };

const entrySchema = z.object({
  kind: z.enum(["demand", "offer"], { message: "Choose Demand or Offer." }),
  amount: z.string().trim().min(1, "Enter the amount.").refine((v) => /^\$?[\d,]{1,12}(\.\d{1,2})?$/.test(v) && Number(v.replace(/[$,]/g, "")) > 0, "Enter an amount like 85,000."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  party: z.string().trim().max(160, "Keep this to 160 characters."),
  note: z.string().trim().max(1000, "Keep the note to 1,000 characters."),
});

// F124: add one demand or offer to a PI matter; audit-logged.
export async function addNegotiationEntry(matterId: string, _prev: NegotiationState, fd: FormData): Promise<NegotiationState> {
  const me = await requireUser();
  const raw = Object.fromEntries(["kind", "amount", "date", "party", "note"].map((k) => [k, String(fd.get(k) ?? "")]));
  const p = entrySchema.safeParse(raw);
  if (!p.success) {
    const errors: NegotiationState["errors"] = {};
    for (const i of p.error.issues) errors[String(i.path[0]) as keyof typeof errors] ??= i.message;
    return { errors, values: raw, attempt: Date.now() };
  }
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { errors: { form: "This matter is no longer open." }, values: raw, attempt: Date.now() };
  if (m.caseType !== "pi") return { errors: { form: "Demands and offers are tracked on Personal Injury matters." }, values: raw, attempt: Date.now() };

  const v = p.data;
  const cents = Math.round(Number(v.amount.replace(/[$,]/g, "")) * 100);
  const id = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(schema.negotiationEntry).values({ id, matterId, kind: v.kind, amountCents: cents, date: v.date, party: v.party || null, note: v.note || null, createdById: me.id }).run();
    audit(tx, me, "create", "matter", matterId,
      `Added ${v.kind} of ${formatMoney(cents)} dated ${formatDate(v.date)}${v.party ? ` (${v.kind === "demand" ? "to" : "from"} ${v.party})` : ""} on ${m.number}`);
  });
  revalidatePath(`/matters/${matterId}`);
  return { ok: true, attempt: Date.now() };
}
