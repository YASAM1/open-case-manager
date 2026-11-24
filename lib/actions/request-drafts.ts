"use server";

import { and, eq, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { getPublicRequest } from "@/lib/form-requests";

// F069: autosave while a client fills a request link. First save marks the request Started.
// Public (no sign-in): only the form's own non-file fields are kept, each capped, and saves are throttled per link.
const saves = new Map<string, number[]>();
const MAX_SAVES_PER_MINUTE = 30;

export async function saveRequestDraft(token: string, values: Record<string, string>): Promise<{ ok: boolean }> {
  const found = getPublicRequest(token);
  if (!found || found.request.status === "completed" || found.request.submissionId) return { ok: false };
  const now = Date.now();
  const recent = (saves.get(token) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= MAX_SAVES_PER_MINUTE) return { ok: false };
  recent.push(now);
  saves.set(token, recent);

  const allowed = new Set(found.form.fieldList.filter((f) => f.type !== "file").map((f) => f.id));
  const draft: Record<string, string> = {};
  for (const [k, v] of Object.entries(values ?? {})) if (allowed.has(k) && typeof v === "string") draft[k] = v.slice(0, 5000);
  const started = Object.values(draft).some((v) => v.trim());
  const r = found.request;
  db.update(schema.formRequest)
    .set({
      draft: JSON.stringify(draft),
      ...(started && r.status !== "started" ? { status: "started" as const, startedAt: r.startedAt ?? new Date(), openedAt: r.openedAt ?? new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(schema.formRequest.id, r.id), ne(schema.formRequest.status, "completed")))
    .run();
  return { ok: true };
}
