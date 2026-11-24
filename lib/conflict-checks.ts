import { desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db, schema } from "@/db";
import { searchConflicts, type ConflictHit } from "@/lib/conflicts";
import type { CurrentUser } from "@/lib/current-user";

const runBy = alias(schema.user, "run_by");
const approvedBy = alias(schema.user, "approved_by");

export const MAX_NAMES = 6;

// Names typed one per line → cleaned, de-duplicated list.
export function parseNames(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const n = line.trim().replace(/\s+/g, " ").slice(0, 120);
    if (n.length < 2 || seen.has(n.toLowerCase())) continue;
    seen.add(n.toLowerCase());
    out.push(n);
  }
  return out.slice(0, MAX_NAMES);
}

// Search each name; a lead never conflicts with itself.
export function runSearch(names: string[], excludeLeadId?: string | null) {
  return names.map((name) => ({
    name,
    hits: searchConflicts(name).filter((h: ConflictHit) => !(h.kind === "lead" && h.recordId === excludeLeadId)),
  }));
}

export type CheckRow = NonNullable<ReturnType<typeof getCheck>>;

function selectChecks() {
  return db
    .select({ c: schema.conflictCheck, runByName: runBy.name, approvedByName: approvedBy.name })
    .from(schema.conflictCheck)
    .innerJoin(runBy, eq(runBy.id, schema.conflictCheck.runById))
    .leftJoin(approvedBy, eq(approvedBy.id, schema.conflictCheck.approvedById));
}

function shape(r: { c: typeof schema.conflictCheck.$inferSelect; runByName: string; approvedByName: string | null }) {
  return {
    ...r.c,
    runByName: r.runByName,
    approvedByName: r.approvedByName,
    namesList: JSON.parse(r.c.names) as string[],
    hitsList: JSON.parse(r.c.hits) as { name: string; role: string; record: string }[],
  };
}

export function getCheck(checkId: string) {
  const r = selectChecks().where(eq(schema.conflictCheck.id, checkId)).get();
  return r ? shape(r) : null;
}

export function latestLeadCheck(leadId: string) {
  const r = selectChecks().where(eq(schema.conflictCheck.leadId, leadId)).orderBy(desc(schema.conflictCheck.createdAt)).get();
  return r ? shape(r) : null;
}

export function matterConflictRecord(matterId: string) {
  const r = selectChecks().where(eq(schema.conflictCheck.matterId, matterId)).get();
  return r ? shape(r) : null;
}

// Can a matter be opened on this check? (F034 / F036)
export function checkGate(check: CheckRow | null): { ok: true } | { ok: false; reason: string } {
  if (!check) return { ok: false, reason: "Run a conflict check first" };
  if (check.matterId) return { ok: false, reason: "This conflict check was already used to open a matter. Run a new one." };
  if (check.decision === "potential" && !check.approvedAt) {
    return { ok: false, reason: "Potential conflict · an attorney or admin must approve with a note before this matter opens" };
  }
  return { ok: true };
}

export const canApprove = (me: CurrentUser) => me.role === "attorney" || me.role === "admin";
