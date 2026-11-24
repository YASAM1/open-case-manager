import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

// Matter billing summary (F058, F059): unbilled time, time on draft invoices, and billed (sent or paid) invoices.
export type BillingSummary = {
  feeType: "Hourly" | "Contingency" | "Not set";
  rateCents: number | null;
  unbilledTenths: number;
  unbilledCents: number | null; // null when there is no hourly rate
  billedCents: number; // on sent or paid invoices
  paidCents: number;
  draftTenths: number; // on draft invoices (neither unbilled nor billed yet)
  draftCents: number;
  nonBillableTenths: number;
};

export function billingSummary(matterId: string): BillingSummary | null {
  const m = db.select({ caseType: schema.matter.caseType, rate: schema.matter.hourlyRateCents }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m) return null;
  const entries = db.select({ tenths: schema.timeEntry.tenths, billable: schema.timeEntry.billable, endedAt: schema.timeEntry.endedAt, source: schema.timeEntry.source, invoiceId: schema.timeEntry.invoiceId })
    .from(schema.timeEntry).where(eq(schema.timeEntry.matterId, matterId)).all()
    .filter((e) => !(e.source === "timer" && !e.endedAt)); // a running timer isn't time yet
  const invoices = db.select({ id: schema.invoice.id, status: schema.invoice.status, total: schema.invoice.totalCents }).from(schema.invoice).where(eq(schema.invoice.matterId, matterId)).all();
  const draftIds = new Set(invoices.filter((i) => i.status === "draft").map((i) => i.id));
  const unbilledTenths = entries.filter((e) => e.billable && !e.invoiceId).reduce((n, e) => n + e.tenths, 0);
  const draftTenths = entries.filter((e) => e.invoiceId && draftIds.has(e.invoiceId)).reduce((n, e) => n + e.tenths, 0);
  const nonBillableTenths = entries.filter((e) => !e.billable).reduce((n, e) => n + e.tenths, 0);
  return {
    feeType: m.rate != null ? "Hourly" : m.caseType === "pi" ? "Contingency" : "Not set",
    rateCents: m.rate,
    unbilledTenths,
    unbilledCents: m.rate != null ? Math.round((unbilledTenths * m.rate) / 10) : null,
    billedCents: invoices.filter((i) => i.status !== "draft").reduce((n, i) => n + i.total, 0),
    paidCents: invoices.filter((i) => i.status === "paid").reduce((n, i) => n + i.total, 0),
    draftTenths,
    draftCents: invoices.filter((i) => i.status === "draft").reduce((n, i) => n + i.total, 0),
    nonBillableTenths,
  };
}
