import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { FIRM } from "@/lib/firm";
import { getMatterClients, personName } from "@/lib/matters";

// One invoice with its matter, client and line items (F059).
export function getInvoice(invoiceId: string) {
  const inv = db.select().from(schema.invoice).where(eq(schema.invoice.id, invoiceId)).get();
  if (!inv) return null;
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, inv.matterId)).get();
  if (!m) return null;
  const lines = db.select().from(schema.invoiceLine).where(eq(schema.invoiceLine.invoiceId, invoiceId)).orderBy(asc(schema.invoiceLine.position)).all();
  const client = getMatterClients(m.id)[0];
  return {
    invoice: inv, matter: m, lines, firm: FIRM,
    client: client ? { name: personName(client), email: client.email } : { name: "Client", email: null },
    fileName: `${inv.number} ${m.number}${inv.status === "draft" ? " (DRAFT)" : ""}.pdf`,
  };
}
export type InvoiceView = NonNullable<ReturnType<typeof getInvoice>>;

export const INVOICE_STATUSES = ["draft", "sent", "paid"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

// The /invoices list (F061), newest first, with matter and client names.
export function listInvoices(status?: InvoiceStatus) {
  const rows = db.select({ inv: schema.invoice, matterName: schema.matter.name, matterNumber: schema.matter.number })
    .from(schema.invoice).innerJoin(schema.matter, eq(schema.matter.id, schema.invoice.matterId))
    .orderBy(desc(schema.invoice.issuedOn), desc(schema.invoice.number)).all();
  const all = rows.map((r) => { const c = getMatterClients(r.inv.matterId)[0]; return { ...r.inv, matterName: r.matterName, matterNumber: r.matterNumber, client: c ? personName(c) : "—" }; });
  const totals = Object.fromEntries(INVOICE_STATUSES.map((s) => [s, { count: all.filter((i) => i.status === s).length, cents: all.filter((i) => i.status === s).reduce((n, i) => n + i.totalCents, 0) }])) as Record<InvoiceStatus, { count: number; cents: number }>;
  return { invoices: status ? all.filter((i) => i.status === status) : all, totals, count: all.length };
}
