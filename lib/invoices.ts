import { asc, eq } from "drizzle-orm";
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
