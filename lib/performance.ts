import { and, asc, desc, eq, gte, inArray, isNull, like, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { monthRange } from "@/lib/dashboard";
import { inMonth } from "@/lib/metrics";
import { aiCapCents } from "@/lib/settings";

// Admin performance (F093). Attorneys only (partners and associates: roles admin + attorney), never paralegals.
//  Collected   = invoices on the attorney's matters paid in the month
//  Billed      = invoices on the attorney's matters issued (sent/paid) in the month
//  Collection  = collected ÷ billed
//  Hours       = the attorney's billable hours in the month, vs their monthly target (user.billableTargetHours)
//  Realization = amount billed for the attorney's own time ÷ that time at the standard rate, on invoices issued
//                in the month (write-downs pull it below 100%)
// The firm row adds up the same numerators and denominators, so it always matches the attorney rows.
export type PerfRow = {
  id: string; name: string; title: string; initials: string; avatarColor: string;
  collected: number; billed: number; tenths: number; targetHours: number | null;
  realizedCents: number; standardCents: number; open: number;
};

export const pct = (num: number, den: number | null) => (den ? Math.round((num / den) * 100) : null);
export const utilization = (r: Pick<PerfRow, "tenths" | "targetHours">) => pct(r.tenths / 10, r.targetHours);
export const realization = (r: Pick<PerfRow, "realizedCents" | "standardCents">) => pct(r.realizedCents, r.standardCents);
export const collection = (r: Pick<PerfRow, "collected" | "billed">) => pct(r.collected, r.billed);

export function attorneyPerformance(month: string): { rows: PerfRow[]; firm: PerfRow } {
  const attorneys = db.select().from(schema.user).where(inArray(schema.user.role, ["admin", "attorney"])).all();
  const matters = db.select({ id: schema.matter.id, attorneyId: schema.matter.attorneyId, archivedAt: schema.matter.archivedAt, closedOn: schema.matter.closedOn }).from(schema.matter).all();
  const ownerOf = new Map(matters.map((m) => [m.id, m.attorneyId]));
  const invoices = db.select().from(schema.invoice).where(inArray(schema.invoice.status, ["sent", "paid"])).all();
  // A running timer has 0 tenths until it stops, so it adds nothing here.
  const time = db.select().from(schema.timeEntry).where(and(like(schema.timeEntry.date, `${month}-%`), eq(schema.timeEntry.billable, true))).all();
  const issued = invoices.filter((i) => i.issuedOn.startsWith(month));
  const lines = issued.length
    ? db.select().from(schema.invoiceLine).where(inArray(schema.invoiceLine.invoiceId, issued.map((i) => i.id))).all()
    : [];
  const entryUser = new Map(
    (lines.length ? db.select({ id: schema.timeEntry.id, userId: schema.timeEntry.userId }).from(schema.timeEntry).all() : []).map((e) => [e.id, e.userId]),
  );

  const rows = attorneys
    .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "admin" ? -1 : 1))
    .map((a): PerfRow => {
      const mine = (i: { matterId: string }) => ownerOf.get(i.matterId) === a.id;
      const myLines = lines.filter((l) => l.timeEntryId && entryUser.get(l.timeEntryId) === a.id);
      return {
        id: a.id, name: a.name, title: a.title, initials: a.initials, avatarColor: a.avatarColor,
        collected: invoices.filter((i) => mine(i) && i.status === "paid" && inMonth(i.paidAt, month)).reduce((n, i) => n + i.totalCents, 0),
        billed: issued.filter(mine).reduce((n, i) => n + i.totalCents, 0),
        tenths: time.filter((e) => e.userId === a.id).reduce((n, e) => n + e.tenths, 0),
        targetHours: a.billableTargetHours,
        realizedCents: myLines.reduce((n, l) => n + l.amountCents, 0),
        standardCents: myLines.reduce((n, l) => n + Math.round((l.tenths * l.rateCents) / 10), 0),
        open: matters.filter((m) => m.attorneyId === a.id && !m.archivedAt && !m.closedOn).length,
      };
    });
  const sum = (k: "collected" | "billed" | "tenths" | "realizedCents" | "standardCents" | "open") => rows.reduce((n, r) => n + r[k], 0);
  const firm: PerfRow = {
    id: "firm", name: "Firm total", title: "", initials: "", avatarColor: "",
    collected: sum("collected"), billed: sum("billed"), tenths: sum("tenths"),
    targetHours: rows.some((r) => r.targetHours != null) ? rows.reduce((n, r) => n + (r.targetHours ?? 0), 0) : null,
    realizedCents: sum("realizedCents"), standardCents: sum("standardCents"), open: sum("open"),
  };
  return { rows, firm };
}

// F094: unpaid (sent) invoices by days since they were issued, as of today.
export const AGE_BUCKETS = [
  { key: "0-30", label: "0–30 days", max: 30 },
  { key: "31-60", label: "31–60 days", max: 60 },
  { key: "61-90", label: "61–90 days", max: 90 },
  { key: "90+", label: "90+ days", max: Infinity },
] as const;

export function unpaidAging(now = new Date()) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const unpaid = db
    .select({ inv: schema.invoice, matter: schema.matter.number })
    .from(schema.invoice)
    .innerJoin(schema.matter, eq(schema.matter.id, schema.invoice.matterId))
    .where(eq(schema.invoice.status, "sent"))
    .all()
    .map(({ inv, matter }) => {
      const [y, m, d] = inv.issuedOn.split("-").map(Number);
      return { id: inv.id, number: inv.number, matter, totalCents: inv.totalCents, days: Math.max(0, Math.round((today - Date.UTC(y, m - 1, d)) / 86_400_000)) };
    });
  const buckets = AGE_BUCKETS.map((b, i) => {
    const min = i === 0 ? 0 : AGE_BUCKETS[i - 1].max + 1;
    const inv = unpaid.filter((u) => u.days >= min && u.days <= b.max).sort((a, z) => z.days - a.days);
    return { ...b, invoices: inv, count: inv.length, cents: inv.reduce((n, u) => n + u.totalCents, 0) };
  });
  return { buckets, total: buckets.reduce((n, b) => n + b.cents, 0) };
}

// F094: origination credit — who brought in each matter signed (opened) in the month.
export function originations(month: string) {
  return db
    .select({ id: schema.matter.id, number: schema.matter.number, name: schema.matter.name, openedOn: schema.matter.openedOn,
      attorneyId: schema.matter.attorneyId, originatedById: schema.matter.originatedById })
    .from(schema.matter)
    .where(and(isNull(schema.matter.archivedAt), like(schema.matter.openedOn, `${month}-%`)))
    .orderBy(desc(schema.matter.openedOn), asc(schema.matter.number))
    .all()
    .map((m) => ({ ...m, originatorId: m.originatedById ?? m.attorneyId }));
}

// F095: AI usage log for the month: latest runs (newest first) and the month's total vs the firm cap.
const DRAFT_OUTCOME: Record<string, { label: string; tone: "warn" | "ok" | "muted" | "danger" }> = {
  needs_review: { label: "Awaiting", tone: "warn" }, approved: { label: "Approved", tone: "ok" }, rejected: { label: "Rejected", tone: "danger" },
  skipped: { label: "Skipped", tone: "muted" }, failed: { label: "Failed", tone: "danger" }, drafting: { label: "Running", tone: "muted" },
};

export function aiUsage(month: string, limit = 8) {
  const { start, end } = monthRange(month);
  const inMonthRuns = and(gte(schema.aiRun.createdAt, start), lt(schema.aiRun.createdAt, end));
  const totals = db.select({ cost: sql<number>`coalesce(sum(${schema.aiRun.costMicros}), 0)`, runs: sql<number>`count(*)` }).from(schema.aiRun).where(inMonthRuns).get()!;
  const runs = db
    .select({ run: schema.aiRun, matter: schema.matter.name, matterNumber: schema.matter.number, who: schema.user.name, draftStatus: schema.aiDraft.status })
    .from(schema.aiRun)
    .leftJoin(schema.matter, eq(schema.matter.id, schema.aiRun.matterId))
    .leftJoin(schema.user, eq(schema.user.id, schema.aiRun.userId))
    .leftJoin(schema.aiDraft, eq(schema.aiDraft.id, schema.aiRun.draftId))
    .where(inMonthRuns)
    .orderBy(desc(schema.aiRun.createdAt))
    .limit(limit)
    .all()
    .map((r) => {
      const o = r.draftStatus ? DRAFT_OUTCOME[r.draftStatus] : null;
      const outcome = o ?? { label: r.run.outcome ?? "Done", tone: r.run.outcome === "Failed" ? "danger" as const : r.run.outcome === "Flagged" ? "warn" as const : "muted" as const };
      return { id: r.run.id, at: r.run.createdAt, action: r.run.action, matter: r.matter, matterNumber: r.matterNumber, matterId: r.run.matterId,
        by: r.who ?? "Automation", outcome, costMicros: r.run.costMicros, model: r.run.model };
    });
  return { totalMicros: Number(totals.cost), runCount: Number(totals.runs), runs, capCents: aiCapCents() };
}
