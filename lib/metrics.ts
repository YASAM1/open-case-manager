import { and, eq, inArray, isNull, like } from "drizzle-orm";
import { db, schema } from "@/db";
import { CLOSED_STAGE, type CaseType } from "@/lib/domain";
import { monthRange } from "@/lib/dashboard";

// Firm metrics for the dashboard (F085), cost by matter type (F086) and unit economics (F108). All from the database.
const DEFAULT_CONTINGENCY = 33.3; // used only when a settled PI matter has no percentage on file

export function prevMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const inMonth = (d: Date | null, month: string) => { if (!d) return false; const { start, end } = monthRange(month); return d >= start && d < end; };

export function revenue(month: string) {
  const inv = db.select().from(schema.invoice).where(inArray(schema.invoice.status, ["sent", "paid"])).all();
  const collected = inv.filter((i) => i.status === "paid" && inMonth(i.paidAt, month)).reduce((n, i) => n + i.totalCents, 0);
  const billed = inv.filter((i) => i.issuedOn.startsWith(month)).reduce((n, i) => n + i.totalCents, 0);
  return { collected, billed };
}

export function spend(month: string) {
  const rows = db.select().from(schema.adSpend).where(eq(schema.adSpend.month, month)).all();
  return { total: rows.reduce((n, r) => n + r.amountCents, 0), byChannel: new Map(rows.map((r) => [r.channel, r.amountCents])), channels: rows.filter((r) => r.amountCents > 0).length };
}

export function signedMatters(month: string) {
  return db.select().from(schema.matter).where(and(isNull(schema.matter.archivedAt), like(schema.matter.openedOn, `${month}-%`))).all();
}

// Average fee a matter of each type brings in, from history: PI = settlement × contingency %; Family = billed per matter.
export function averageCaseValue(): Record<CaseType, number | null> {
  const settled = db.select().from(schema.matter).where(and(eq(schema.matter.caseType, "pi"), eq(schema.matter.stage, CLOSED_STAGE))).all()
    .filter((m) => m.outcomeAmountCents && m.outcomeAmountCents > 0);
  const pi = settled.length ? settled.reduce((n, m) => n + (m.outcomeAmountCents! * (m.contingencyPct ?? DEFAULT_CONTINGENCY)) / 100, 0) / settled.length : null;
  const famInv = db.select({ matterId: schema.invoice.matterId, total: schema.invoice.totalCents }).from(schema.invoice)
    .innerJoin(schema.matter, eq(schema.matter.id, schema.invoice.matterId))
    .where(and(eq(schema.matter.caseType, "family"), inArray(schema.invoice.status, ["sent", "paid"]))).all();
  const perMatter = new Map<string, number>();
  for (const i of famInv) perMatter.set(i.matterId, (perMatter.get(i.matterId) ?? 0) + i.total);
  const family = perMatter.size ? [...perMatter.values()].reduce((a, b) => a + b, 0) / perMatter.size : null;
  return { pi: pi === null ? null : Math.round(pi), family: family === null ? null : Math.round(family) };
}

export function firmMetrics(month: string) {
  const prev = prevMonth(month);
  const rev = revenue(month), revPrev = revenue(prev);
  const sp = spend(month), spPrev = spend(prev);
  const signed = signedMatters(month), signedPrev = signedMatters(prev);
  const cps = signed.length && sp.total ? Math.round(sp.total / signed.length) : null;
  const cpsPrev = signedPrev.length && spPrev.total ? Math.round(spPrev.total / signedPrev.length) : null;
  const open = db.select({ caseType: schema.matter.caseType, stage: schema.matter.stage }).from(schema.matter).where(isNull(schema.matter.archivedAt)).all().filter((m) => m.stage !== CLOSED_STAGE);
  const avg = averageCaseValue();
  const pipeline = open.reduce((n, m) => n + (avg[m.caseType] ?? 0), 0);
  return {
    month, prev,
    collected: rev.collected, collectedPrev: revPrev.collected, billed: rev.billed,
    adSpend: sp.total, spendChannels: sp.channels,
    costPerSigned: cps, costPerSignedPrev: cpsPrev,
    signed: signed.length, signedPi: signed.filter((m) => m.caseType === "pi").length, signedFamily: signed.filter((m) => m.caseType === "family").length,
    pipeline, openMatters: open.length, avgCaseValue: avg,
  };
}
