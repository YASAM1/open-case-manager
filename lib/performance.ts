import { and, eq, inArray, like } from "drizzle-orm";
import { db, schema } from "@/db";
import { inMonth } from "@/lib/metrics";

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
