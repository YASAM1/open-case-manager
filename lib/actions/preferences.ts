"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";

// F096: remember light / dark mode on the signed-in person's account (any role; only their own row).
export async function setTheme(theme: string): Promise<{ ok: boolean }> {
  const me = await requireUser();
  const parsed = z.enum(["light", "dark"]).safeParse(theme);
  if (!parsed.success) return { ok: false };
  db.transaction((tx) => {
    tx.update(schema.user).set({ theme: parsed.data, updatedAt: new Date() }).where(eq(schema.user.id, me.id)).run();
    audit(tx, me, "update", "user", me.id, `Switched to ${parsed.data} mode`);
  });
  return { ok: true };
}
