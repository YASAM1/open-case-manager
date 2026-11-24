"use server";

import { and, asc, eq, isNull, like } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { formatMoney } from "@/lib/format";

export type InvoiceResult = { ok: false; error: string };

// F059: turn the matter's unbilled billable time into a draft invoice. Attorneys and admins only (rates).
export async function prepareInvoice(matterId: string): Promise<InvoiceResult> {
  const me = await requireUser(["admin", "attorney"]);
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { ok: false, error: "This matter is archived." };
  if (m.hourlyRateCents == null) return { ok: false, error: "Set an hourly rate on the matter first (Edit matter)." };
  const rate = m.hourlyRateCents;

  const invoiceId = db.transaction((tx) => {
    const entries = tx
      .select({ e: schema.timeEntry, who: schema.user.name })
      .from(schema.timeEntry)
      .innerJoin(schema.user, eq(schema.user.id, schema.timeEntry.userId))
      .where(and(eq(schema.timeEntry.matterId, matterId), eq(schema.timeEntry.billable, true), isNull(schema.timeEntry.invoiceId)))
      .orderBy(asc(schema.timeEntry.date), asc(schema.timeEntry.createdAt))
      .all()
      .filter((r) => !(r.e.source === "timer" && !r.e.endedAt) && r.e.tenths > 0);
    if (!entries.length) return null;

    const today = new Date();
    const issuedOn = today.toLocaleDateString("en-CA");
    const due = new Date(today); due.setDate(due.getDate() + 30);
    const year = today.getFullYear();
    const n = tx.select({ number: schema.invoice.number }).from(schema.invoice).where(like(schema.invoice.number, `INV-${year}-%`)).all()
      .reduce((max, r) => Math.max(max, Number(r.number.split("-")[2])), 0) + 1;
    const number = `INV-${year}-${String(n).padStart(4, "0")}`;
    const id = crypto.randomUUID();
    const lines = entries.map((r, i) => ({
      id: crypto.randomUUID(), invoiceId: id, timeEntryId: r.e.id, date: r.e.date, timekeeper: r.who, description: r.e.description,
      tenths: r.e.tenths, rateCents: rate, amountCents: Math.round((r.e.tenths * rate) / 10), position: i,
    }));
    const total = lines.reduce((s, l) => s + l.amountCents, 0);
    tx.insert(schema.invoice).values({ id, number, matterId, status: "draft", issuedOn, dueOn: due.toLocaleDateString("en-CA"), totalCents: total, createdById: me.id }).run();
    tx.insert(schema.invoiceLine).values(lines).run();
    for (const r of entries) tx.update(schema.timeEntry).set({ invoiceId: id, updatedAt: new Date() }).where(eq(schema.timeEntry.id, r.e.id)).run();
    audit(tx, me, "create", "invoice", id, `Prepared draft invoice ${number} for ${m.number}: ${lines.length} ${lines.length === 1 ? "entry" : "entries"}, ${formatMoney(total)}`);
    return id;
  });
  if (!invoiceId) return { ok: false, error: "There's no unbilled billable time on this matter." };
  revalidatePath(`/matters/${matterId}`);
  redirect(`/invoices/${invoiceId}`);
}
