"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { deleteGmailToken, readGmailToken } from "@/lib/gmail/token";

// Disconnect Gmail (F052; F055 logs emails by hand while it's disconnected). Revokes the token at Google too.
export async function disconnectGmail(): Promise<void> {
  const me = await requireUser(["admin"]);
  const t = await readGmailToken();
  if (!t) return;
  await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: t.refreshToken }),
  }).catch(() => null); // still disconnect locally if Google can't be reached
  await deleteGmailToken();
  audit(db, me, "update", "integration", "gmail", `Disconnected Gmail (${t.email})`);
  revalidatePath("/settings/integrations");
}
