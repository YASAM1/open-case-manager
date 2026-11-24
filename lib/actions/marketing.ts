"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { formatMoney } from "@/lib/format";
import { amountToCents } from "@/lib/money";
import { referralLabels } from "@/lib/referral-sources";

export type SpendResult = { ok: true } | { ok: false; error: string };


const spendSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month."),
  channel: z.string().trim().min(1, "Choose a channel."),
  amount: z.string(),
});

// F089: set one channel's ad spend for one month (upsert). Admins and attorneys; audit-logged.
export async function saveSpend(month: string, channel: string, amount: string): Promise<SpendResult> {
  const me = await requireUser(["admin", "attorney"]);
  const parsed = spendSchema.safeParse({ month, channel, amount });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the entry." };
  if (!referralLabels().includes(parsed.data.channel)) return { ok: false, error: "Choose a channel from the list (add new ones in Settings → Referral sources)." };
  const cents = amountToCents(parsed.data.amount);
  if (cents === null) return { ok: false, error: "Enter an amount in dollars, like 11200 or 11,200.50." };
  const existing = db.select().from(schema.adSpend).where(and(eq(schema.adSpend.month, month), eq(schema.adSpend.channel, parsed.data.channel))).get();
  if (existing?.amountCents === cents) return { ok: true };
  db.transaction((tx) => {
    if (existing) tx.update(schema.adSpend).set({ amountCents: cents, source: "manual", createdById: me.id, updatedAt: new Date() }).where(eq(schema.adSpend.id, existing.id)).run();
    else tx.insert(schema.adSpend).values({ id: crypto.randomUUID(), month, channel: parsed.data.channel, amountCents: cents, source: "manual", createdById: me.id }).run();
    audit(tx, me, existing ? "update" : "create", "ad_spend", `${month}:${parsed.data.channel}`, `Set ${parsed.data.channel} ad spend for ${month} to ${formatMoney(cents)}${existing ? ` (was ${formatMoney(existing.amountCents)})` : ""}`);
  });
  revalidatePath("/marketing");
  revalidatePath("/dashboard");
  return { ok: true };
}
