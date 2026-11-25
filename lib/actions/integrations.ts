"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { analyzePendingEmails } from "@/lib/ai/untrusted";
import { syncDemoLabel } from "@/lib/gmail/sync";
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

export type SyncState = { message?: string; error?: string; attempt?: number };

// F053: Sync — import messages under the demo label only. Admin only; audit-logged.
export async function syncGmail(_prev: SyncState, _fd: FormData): Promise<SyncState> {
  const me = await requireUser(["admin"]);
  let r: Awaited<ReturnType<typeof syncDemoLabel>>;
  try { r = await syncDemoLabel(); } catch { return { error: "Gmail couldn't be reached. Try again in a minute.", attempt: Date.now() }; }
  if (!r.ok) return { error: r.error, attempt: Date.now() };
  const ai = await analyzePendingEmails(); // F116: summarize + flag; display only
  audit(db, me, "update", "integration", "gmail", `Synced Gmail label “${r.label}”: ${r.imported} imported (${r.matched} linked to matters, ${r.unmatched} not matched), ${r.skipped} already imported; AI read ${ai.analyzed}, flagged ${ai.flagged}`);
  revalidatePath("/matters", "layout");
  revalidatePath("/inbox");
  return {
    message: r.imported
      ? `Imported ${r.imported} ${r.imported === 1 ? "email" : "emails"} from “${r.label}”: ${r.matched} linked to matters${r.unmatched ? `, ${r.unmatched} not matched to a client` : ""}.`
      : `No new emails under “${r.label}”${r.skipped ? ` (${r.skipped} already imported)` : ""}.`
      + (ai.analyzed ? ` AI summarized ${ai.analyzed}${ai.flagged ? `; ${ai.flagged} flagged for instructions aimed at the AI (ignored)` : ""}.` : ""),
    attempt: Date.now(),
  };
}
