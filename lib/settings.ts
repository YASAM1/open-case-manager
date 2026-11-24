import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

// Firm settings stored in the database (app_setting), with defaults when a key has never been saved.
export const DEFAULT_AI_CAP_CENTS = 2_000_000; // $20,000 / month (CLAUDE.md)

export function getSetting(key: string): string | null {
  return db.select({ value: schema.appSetting.value }).from(schema.appSetting).where(eq(schema.appSetting.key, key)).get()?.value ?? null;
}

export function aiCapCents(): number {
  const v = Number(getSetting("ai_firm_cap_cents"));
  return Number.isInteger(v) && v > 0 ? v : DEFAULT_AI_CAP_CENTS;
}
