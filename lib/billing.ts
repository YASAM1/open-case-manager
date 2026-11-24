import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

// Matter billing summary (F058). Billed amounts come from invoices (F059); until then every billable entry is unbilled.
export type BillingSummary = {
  feeType: "Hourly" | "Contingency" | "Not set";
  rateCents: number | null;
  unbilledTenths: number;
  unbilledCents: number | null; // null when there is no hourly rate
  billedCents: number;
  nonBillableTenths: number;
};

export function billingSummary(matterId: string): BillingSummary | null {
  const m = db.select({ caseType: schema.matter.caseType, rate: schema.matter.hourlyRateCents }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m) return null;
  const entries = db.select({ tenths: schema.timeEntry.tenths, billable: schema.timeEntry.billable, endedAt: schema.timeEntry.endedAt, source: schema.timeEntry.source })
    .from(schema.timeEntry).where(eq(schema.timeEntry.matterId, matterId)).all()
    .filter((e) => !(e.source === "timer" && !e.endedAt)); // a running timer isn't time yet
  const unbilledTenths = entries.filter((e) => e.billable).reduce((n, e) => n + e.tenths, 0);
  const nonBillableTenths = entries.filter((e) => !e.billable).reduce((n, e) => n + e.tenths, 0);
  return {
    feeType: m.rate != null ? "Hourly" : m.caseType === "pi" ? "Contingency" : "Not set",
    rateCents: m.rate,
    unbilledTenths,
    unbilledCents: m.rate != null ? Math.round((unbilledTenths * m.rate) / 10) : null,
    billedCents: 0,
    nonBillableTenths,
  };
}
