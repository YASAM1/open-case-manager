import { and, desc, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db, schema } from "@/db";
import type { DraftContent } from "@/lib/ai/steps";

const reviewer = alias(schema.user, "reviewer");

export type DraftRow = Awaited<ReturnType<typeof listDrafts>>[number];

// Review queue (F030): drafts waiting on a human first, then everything else newest first.
export function listDrafts(statuses?: (typeof schema.aiDraft.$inferSelect)["status"][], matterId?: string) {
  const rows = db
    .select({
      d: schema.aiDraft,
      matterNumber: schema.matter.number, matterName: schema.matter.name,
      reviewerName: reviewer.name,
    })
    .from(schema.aiDraft)
    .innerJoin(schema.matter, eq(schema.matter.id, schema.aiDraft.matterId))
    .leftJoin(reviewer, eq(reviewer.id, schema.aiDraft.reviewedById))
    .where(and(statuses ? inArray(schema.aiDraft.status, statuses) : undefined, matterId ? eq(schema.aiDraft.matterId, matterId) : undefined))
    .orderBy(desc(schema.aiDraft.createdAt))
    .all();
  return rows.map((r) => ({
    ...r.d,
    matterNumber: r.matterNumber,
    matterName: r.matterName,
    reviewerName: r.reviewerName,
    inputsList: JSON.parse(r.d.inputs) as string[],
    parsed: r.d.content ? (JSON.parse(r.d.content) as DraftContent) : null,
  }));
}
