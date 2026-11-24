import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { CaseType } from "@/lib/domain";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Item = { title: string; dueInDays: number; owner: "attorney" | "paralegal" };

// Stage checklists (F028). Entering a stage creates these tasks with due dates counted from today.
// These are the starting defaults; the database copy (Settings → Workflows, F074) is what actually runs.
export const STAGE_CHECKLISTS: Record<CaseType, Record<string, Item[]>> = {
  pi: {
    Intake: [
      { title: "Send engagement letter", dueInDays: 1, owner: "attorney" },
      { title: "Request police report", dueInDays: 3, owner: "paralegal" },
    ],
    Investigation: [
      { title: "Request medical records", dueInDays: 5, owner: "paralegal" },
      { title: "Photograph scene and vehicle damage", dueInDays: 3, owner: "paralegal" },
    ],
    Treatment: [{ title: "Check in with client on treatment progress", dueInDays: 14, owner: "paralegal" }],
    Demand: [
      { title: "Gather medical bills", dueInDays: 2, owner: "paralegal" },
      { title: "Request wage-loss letter from employer", dueInDays: 4, owner: "paralegal" },
      { title: "Compile damages summary", dueInDays: 5, owner: "paralegal" },
      { title: "Draft demand letter", dueInDays: 7, owner: "attorney" },
    ],
    Negotiation: [{ title: "Review latest offer with client", dueInDays: 3, owner: "attorney" }],
    Litigation: [{ title: "Calendar response deadline", dueInDays: 2, owner: "paralegal" }],
  },
  family: {
    Retained: [
      { title: "Send engagement letter", dueInDays: 1, owner: "attorney" },
      { title: "Collect financial documents", dueInDays: 10, owner: "paralegal" },
    ],
    "Petition Filed": [{ title: "Arrange service of petition", dueInDays: 10, owner: "paralegal" }],
    Disclosures: [
      { title: "Prepare FL-150 income and expense declaration", dueInDays: 14, owner: "paralegal" },
      { title: "Exchange preliminary disclosures", dueInDays: 30, owner: "attorney" },
    ],
    Mediation: [{ title: "Prepare mediation brief", dueInDays: 7, owner: "attorney" }],
    Hearing: [{ title: "Assemble hearing binder", dueInDays: 5, owner: "paralegal" }],
  },
};

const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
};

// Runs the checklist for the stage a matter just entered. Call inside the stage-change transaction.
export function runStageAutomation(
  tx: Tx,
  m: { id: string; caseType: CaseType; attorneyId: string; paralegalId: string | null },
  stage: string,
  trigger: string,
) {
  const items = getStageChecklist(m.caseType, stage).items;
  if (items.length === 0) return null;
  const runId = crypto.randomUUID();
  const name = `${stage} checklist`;
  tx.insert(schema.automationRun).values({ id: runId, matterId: m.id, stage, name, trigger, tasksCreated: items.length }).run();
  for (const it of items) {
    tx.insert(schema.task).values({
      id: crypto.randomUUID(), matterId: m.id, title: it.title,
      ownerId: it.owner === "paralegal" ? m.paralegalId ?? m.attorneyId : m.attorneyId,
      dueDate: addDays(it.dueInDays), source: "automation", automationRunId: runId,
    }).run();
  }
  return { runId, name, tasksCreated: items.length };
}

// The checklist that runs for a stage: the database copy, seeded from the defaults the first time (F074).
export function getStageChecklist(caseType: CaseType, stage: string) {
  const where = and(eq(schema.stageChecklist.caseType, caseType), eq(schema.stageChecklist.stage, stage));
  let row = db.select().from(schema.stageChecklist).where(where).get();
  if (!row) {
    db.insert(schema.stageChecklist).values({ caseType, stage, items: JSON.stringify(STAGE_CHECKLISTS[caseType][stage] ?? []) }).onConflictDoNothing().run();
    row = db.select().from(schema.stageChecklist).where(where).get()!;
  }
  const by = row.updatedById ? db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, row.updatedById)).get()?.name ?? null : null;
  return { items: JSON.parse(row.items) as Item[], updatedAt: row.updatedAt, updatedBy: by };
}
