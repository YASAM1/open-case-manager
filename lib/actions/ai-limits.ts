"use server";

import { eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { formatMoney } from "@/lib/format";
import { amountToCents } from "@/lib/money";
import { aiCapCents, automationLimitCents } from "@/lib/settings";

export type LimitResult = { ok: true } | { ok: false; error: string };

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
function upsertSetting(tx: Tx, key: string, value: string, userId: string) {
  const before = tx.select().from(schema.appSetting).where(eq(schema.appSetting.key, key)).get();
  if (before) tx.update(schema.appSetting).set({ value, updatedById: userId, updatedAt: new Date() }).where(eq(schema.appSetting.key, key)).run();
  else tx.insert(schema.appSetting).values({ key, value, updatedById: userId }).run();
  return before?.value ?? null;
}

const personalTotal = (exceptUserId?: string) =>
  db.select({ id: schema.user.id, cents: schema.user.aiLimitCents }).from(schema.user).where(isNotNull(schema.user.aiLimitCents)).all()
    .filter((u) => u.id !== exceptUserId).reduce((n, u) => n + (u.cents ?? 0), 0);

// F111/F112: the firm's monthly AI cap. Admins only; audit-logged. Personal limits are not changed here.
export async function saveFirmCap(amount: string): Promise<LimitResult> {
  const me = await requireUser(["admin"]);
  const cents = amountToCents(typeof amount === "string" ? amount : "");
  if (cents === null || cents <= 0) return { ok: false, error: "Enter the monthly cap in dollars, like 20000." };
  const was = aiCapCents();
  if (cents === was) return { ok: true };
  db.transaction((tx) => {
    upsertSetting(tx, "ai_firm_cap_cents", String(cents), me.id);
    audit(tx, me, "update", "setting", "ai_firm_cap_cents", `Set the firm AI cap to ${formatMoney(cents)} (was ${formatMoney(was)})`);
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

const targetSchema = z.union([z.literal("automation"), z.string().min(1).max(64)]);

// F111: one person's (or the automations') monthly AI limit. Limits may not add up to more than the firm cap.
export async function saveAiLimit(target: string, amount: string): Promise<LimitResult> {
  const me = await requireUser(["admin"]);
  const t = targetSchema.safeParse(target);
  if (!t.success) return { ok: false, error: "Unknown person." };
  const cents = amountToCents(typeof amount === "string" ? amount : "");
  if (cents === null) return { ok: false, error: "Enter a monthly limit in dollars, like 5000." };
  const cap = aiCapCents();
  if (t.data === "automation") {
    const total = personalTotal() + cents;
    if (total > cap) return { ok: false, error: `Limits would total ${formatMoney(total)}, more than the ${formatMoney(cap)} firm cap.` };
    const was = automationLimitCents();
    db.transaction((tx) => {
      upsertSetting(tx, "ai_limit_automation_cents", String(cents), me.id);
      audit(tx, me, "update", "setting", "ai_limit_automation_cents", `Set the automations' AI limit to ${formatMoney(cents)} (was ${formatMoney(was)})`);
    });
  } else {
    const person = db.select().from(schema.user).where(eq(schema.user.id, t.data)).get();
    if (!person) return { ok: false, error: "Unknown person." };
    const total = personalTotal(person.id) + automationLimitCents() + cents;
    if (total > cap) return { ok: false, error: `Limits would total ${formatMoney(total)}, more than the ${formatMoney(cap)} firm cap.` };
    db.transaction((tx) => {
      tx.update(schema.user).set({ aiLimitCents: cents, updatedAt: new Date() }).where(eq(schema.user.id, person.id)).run();
      audit(tx, me, "update", "user", person.id, `Set ${person.name}'s AI limit to ${formatMoney(cents)}${person.aiLimitCents != null ? ` (was ${formatMoney(person.aiLimitCents)})` : ""}`);
    });
  }
  revalidatePath("/admin");
  return { ok: true };
}
