"use server";

import { and, asc, eq, isNull, like } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { z } from "zod";
import { billsHourly } from "@/lib/fees";
import { formatMoney } from "@/lib/format";
import { sendGmail } from "@/lib/gmail/send";
import { renderInvoicePdf } from "@/lib/invoice-pdf";
import { getInvoice } from "@/lib/invoices";

export type InvoiceResult = { ok: false; error: string };

// F059: turn the matter's unbilled billable time into a draft invoice. Attorneys and admins only (rates).
export async function prepareInvoice(matterId: string): Promise<InvoiceResult> {
  const me = await requireUser(["admin", "attorney"]);
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { ok: false, error: "This matter is archived." };
  if (!billsHourly(m.feeType) || m.hourlyRateCents == null) return { ok: false, error: "Invoices from time need an Hourly or Flat fee + hourly arrangement with a rate (Edit matter)." };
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

export type SendInvoiceState = { ok?: boolean; errors?: Partial<Record<"to" | "subject" | "body" | "form", string>>; values?: Record<string, string>; attempt?: number };

const sendSchema = z.object({
  to: z.string().trim().min(1, "To is required.").max(254).refine((s) => !/[\r\n]/.test(s), "One line only.").pipe(z.email("Enter one valid email address.")),
  subject: z.string().trim().min(1, "Subject is required.").max(200).refine((s) => !/[\r\n]/.test(s), "One line only."),
  body: z.string().trim().min(1, "Write a short message.").max(10000),
});

// F060: email the invoice PDF through the connected Gmail and mark it Sent. Only when a person clicks Send.
export async function sendInvoice(invoiceId: string, _prev: SendInvoiceState, fd: FormData): Promise<SendInvoiceState> {
  const me = await requireUser(["admin", "attorney"]);
  const values = { to: String(fd.get("to") ?? ""), subject: String(fd.get("subject") ?? ""), body: String(fd.get("body") ?? "") };
  const parsed = sendSchema.safeParse(values);
  if (!parsed.success) {
    const errors: SendInvoiceState["errors"] = {};
    for (const i of parsed.error.issues) { const k = i.path[0] as "to" | "subject" | "body"; errors[k] ??= i.message; }
    return { errors, values, attempt: Date.now() };
  }
  const v = getInvoice(invoiceId);
  if (!v) return { errors: { form: "This invoice no longer exists." }, values, attempt: Date.now() };
  if (v.invoice.status !== "draft") return { errors: { form: "This invoice was already sent." }, values, attempt: Date.now() };

  // Send it as a sent invoice (no DRAFT banner on the attached copy).
  const pdf = await renderInvoicePdf({ ...v, invoice: { ...v.invoice, status: "sent" } });
  const filename = `${v.invoice.number} ${v.matter.number}.pdf`;
  const { to, subject, body } = parsed.data;
  const sent = await sendGmail(to, subject, body, [{ filename, contentType: "application/pdf", data: pdf }]);
  if (!sent.ok) return { errors: { form: sent.error }, values, attempt: Date.now() };

  const now = new Date();
  db.transaction((tx) => {
    tx.update(schema.invoice).set({ status: "sent", sentAt: now, sentTo: to, sentById: me.id, updatedAt: now }).where(and(eq(schema.invoice.id, invoiceId), eq(schema.invoice.status, "draft"))).run();
    tx.insert(schema.emailMessage).values({
      id: crypto.randomUUID(), matterId: v.matter.id, direction: "outbound", fromAddress: sent.from, toAddress: to, subject,
      body: `${body}\n\nAttachment: ${filename}`, sentAt: now, source: "gmail", gmailMessageId: sent.id, createdById: me.id,
    }).run();
    audit(tx, me, "send", "invoice", invoiceId, `Sent invoice ${v.invoice.number} (${formatMoney(v.invoice.totalCents)}) for ${v.matter.number} to ${to} via Gmail`);
  });
  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath(`/matters/${v.matter.id}`);
  return { ok: true, attempt: Date.now() };
}

// F061: mark a sent invoice as paid (recorded by hand). Attorneys and admins only; audit-logged.
export async function markInvoicePaid(invoiceId: string): Promise<void> {
  const me = await requireUser(["admin", "attorney"]);
  const inv = db.select().from(schema.invoice).where(eq(schema.invoice.id, invoiceId)).get();
  if (!inv || inv.status !== "sent") return;
  const m = db.select({ number: schema.matter.number }).from(schema.matter).where(eq(schema.matter.id, inv.matterId)).get();
  const now = new Date();
  db.transaction((tx) => {
    tx.update(schema.invoice).set({ status: "paid", paidAt: now, paidById: me.id, updatedAt: now }).where(and(eq(schema.invoice.id, invoiceId), eq(schema.invoice.status, "sent"))).run();
    audit(tx, me, "update", "invoice", invoiceId, `Marked invoice ${inv.number} (${formatMoney(inv.totalCents)}) for ${m?.number ?? "matter"} as paid`);
  });
  revalidatePath("/invoices");
  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath(`/matters/${inv.matterId}`);
}
