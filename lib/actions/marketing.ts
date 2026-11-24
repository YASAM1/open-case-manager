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
import { validateSpendCsv } from "@/lib/csv-spend";
import { MAX_METRICS, METRIC_KEYS } from "@/lib/metric-format";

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

// F090: preview a CSV (nothing is saved).
export async function previewSpendCsv(text: string) {
  await requireUser(["admin", "attorney"]);
  return validateSpendCsv(typeof text === "string" ? text : "", referralLabels());
}

// F090: import the valid, non-skipped rows (everything is checked again here).
export async function importSpendCsv(text: string, fileName: string, skip: number[]): Promise<SpendResult & { imported?: number }> {
  const me = await requireUser(["admin", "attorney"]);
  const v = validateSpendCsv(typeof text === "string" ? text : "", referralLabels());
  if (v.error) return { ok: false, error: v.error };
  const skipped = new Set(Array.isArray(skip) ? skip.filter((n) => Number.isInteger(n)) : []);
  const rows = v.rows.filter((r) => !r.error && !skipped.has(r.line));
  const blocked = v.rows.filter((r) => r.error && !skipped.has(r.line));
  if (blocked.length) return { ok: false, error: `Fix or skip row ${blocked.map((r) => r.line).join(", ")} first.` };
  if (!rows.length) return { ok: false, error: "There are no rows to import." };
  db.transaction((tx) => {
    for (const r of rows) {
      const existing = tx.select().from(schema.adSpend).where(and(eq(schema.adSpend.month, r.month), eq(schema.adSpend.channel, r.canonical!))).get();
      if (existing) tx.update(schema.adSpend).set({ amountCents: r.cents!, source: "csv", createdById: me.id, updatedAt: new Date() }).where(eq(schema.adSpend.id, existing.id)).run();
      else tx.insert(schema.adSpend).values({ id: crypto.randomUUID(), month: r.month, channel: r.canonical!, amountCents: r.cents!, source: "csv", createdById: me.id }).run();
    }
    audit(tx, me, "create", "ad_spend", `csv:${Date.now()}`, `Imported ${rows.length} ad-spend ${rows.length === 1 ? "row" : "rows"} from ${String(fileName).slice(0, 80) || "a CSV file"}${skipped.size ? ` (skipped row ${[...skipped].join(", ")})` : ""}`);
  });
  revalidatePath("/marketing");
  revalidatePath("/dashboard");
  return { ok: true, imported: rows.length };
}

// F109: the firm's monthly ad budget (app_setting "marketing_budget_cents"). Admins and attorneys; audit-logged.
export async function saveBudget(amount: string): Promise<SpendResult> {
  const me = await requireUser(["admin", "attorney"]);
  const cents = amountToCents(typeof amount === "string" ? amount : "");
  if (cents === null || cents <= 0) return { ok: false, error: "Enter a monthly budget in dollars, like 30000." };
  const before = db.select().from(schema.appSetting).where(eq(schema.appSetting.key, "marketing_budget_cents")).get();
  db.transaction((tx) => {
    if (before) tx.update(schema.appSetting).set({ value: String(cents), updatedById: me.id, updatedAt: new Date() }).where(eq(schema.appSetting.key, "marketing_budget_cents")).run();
    else tx.insert(schema.appSetting).values({ key: "marketing_budget_cents", value: String(cents), updatedById: me.id }).run();
    audit(tx, me, before ? "update" : "create", "ad_spend", "budget", `Set the monthly ad budget to ${formatMoney(cents)}${before ? ` (was ${formatMoney(Number(before.value))})` : ""}`);
  });
  revalidatePath("/marketing");
  return { ok: true };
}

// F110: which metrics this person shows in the Marketing top row (app_setting "marketing_metrics:<userId>").
export async function saveMetricChoice(keys: string[]): Promise<SpendResult> {
  const me = await requireUser();
  const parsed = z.array(z.enum(METRIC_KEYS)).min(1, "Keep at least one metric.").max(MAX_METRICS, `Up to ${MAX_METRICS} metrics.`).safeParse(Array.isArray(keys) ? [...new Set(keys)] : []);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Choose up to 5 metrics." };
  const key = `marketing_metrics:${me.id}`;
  const value = JSON.stringify(parsed.data);
  db.transaction((tx) => {
    const before = tx.select().from(schema.appSetting).where(eq(schema.appSetting.key, key)).get();
    if (before) tx.update(schema.appSetting).set({ value, updatedById: me.id, updatedAt: new Date() }).where(eq(schema.appSetting.key, key)).run();
    else tx.insert(schema.appSetting).values({ key, value, updatedById: me.id }).run();
    audit(tx, me, "update", "user", me.id, `Chose Marketing metrics: ${parsed.data.join(", ")}`);
  });
  revalidatePath("/marketing");
  return { ok: true };
}
