"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { FIRM } from "@/lib/firm";
import { sendGmail } from "@/lib/gmail/send";

export type EmailFormState = { ok?: boolean; errors?: Partial<Record<"to" | "subject" | "body" | "form", string>>; values?: Record<string, string>; attempt?: number };

const oneLine = (label: string, max: number) => z.string().trim().min(1, `${label} is required.`).max(max).refine((s) => !/[\r\n]/.test(s), `${label} must be one line.`);
const sendSchema = z.object({
  to: oneLine("To", 254).pipe(z.email("Enter one valid email address.")),
  subject: oneLine("Subject", 200),
  body: z.string().trim().min(1, "Write the message.").max(20000, "Keep the message under 20,000 characters."),
});

// F054: a person writes and sends an email from a matter through the connected Gmail. Audit-logged as "send".
export async function sendMatterEmail(matterId: string, _prev: EmailFormState, fd: FormData): Promise<EmailFormState> {
  const me = await requireUser();
  const values = { to: String(fd.get("to") ?? ""), subject: String(fd.get("subject") ?? ""), body: String(fd.get("body") ?? "") };
  const parsed = sendSchema.safeParse(values);
  if (!parsed.success) {
    const errors: EmailFormState["errors"] = {};
    for (const i of parsed.error.issues) { const k = i.path[0] as "to" | "subject" | "body"; errors[k] ??= i.message; }
    return { errors, values, attempt: Date.now() };
  }
  const m = db.select({ number: schema.matter.number, archivedAt: schema.matter.archivedAt }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { errors: { form: "This matter is archived, so emails can't be sent from it." }, values, attempt: Date.now() };

  const { to, subject, body } = parsed.data;
  const sent = await sendGmail(to, subject, body);
  if (!sent.ok) return { errors: { form: sent.error }, values, attempt: Date.now() };

  db.transaction((tx) => {
    tx.insert(schema.emailMessage).values({
      id: crypto.randomUUID(), matterId, direction: "outbound", fromAddress: sent.from, toAddress: to, subject, body,
      sentAt: new Date(), source: "gmail", gmailMessageId: sent.id, createdById: me.id,
    }).run();
    audit(tx, me, "send", "matter", matterId, `Sent email "${subject}" to ${to} from ${m.number} via Gmail`);
  });
  revalidatePath(`/matters/${matterId}`);
  return { ok: true, attempt: Date.now() };
}

export type LogEmailState = { ok?: boolean; errors?: Partial<Record<"direction" | "other" | "date" | "subject" | "body" | "form", string>>; values?: Record<string, string>; attempt?: number };

const logSchema = z.object({
  direction: z.enum(["inbound", "outbound"], "Choose whether the email was received or sent."),
  other: oneLine("Email address", 254).pipe(z.email("Enter one valid email address.")),
  date: z.iso.date("Enter the date of the email.").refine((d) => d <= new Date().toLocaleDateString("en-CA"), "The date can't be in the future."),
  subject: oneLine("Subject", 200),
  body: z.string().trim().min(1, "Paste or write the email text.").max(50000, "Keep it under 50,000 characters."),
});

// F055: log an email by hand (for example when Gmail isn't connected). Nothing is sent. Audit-logged.
export async function logEmail(matterId: string, _prev: LogEmailState, fd: FormData): Promise<LogEmailState> {
  const me = await requireUser();
  const values = Object.fromEntries(["direction", "other", "date", "subject", "body"].map((k) => [k, String(fd.get(k) ?? "")]));
  const parsed = logSchema.safeParse(values);
  if (!parsed.success) {
    const errors: LogEmailState["errors"] = {};
    for (const i of parsed.error.issues) { const k = i.path[0] as keyof NonNullable<LogEmailState["errors"]>; errors[k] ??= i.message; }
    return { errors, values, attempt: Date.now() };
  }
  const m = db.select({ number: schema.matter.number, archivedAt: schema.matter.archivedAt }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { errors: { form: "This matter is archived, so emails can't be logged on it." }, values, attempt: Date.now() };

  const { direction, other, date, subject, body } = parsed.data;
  const firm = FIRM.email;
  const id = crypto.randomUUID();
  const now = new Date();
  const sentAt = date === now.toLocaleDateString("en-CA") ? now : new Date(`${date}T12:00:00`);
  db.transaction((tx) => {
    tx.insert(schema.emailMessage).values({
      id, matterId, direction, fromAddress: direction === "inbound" ? other : firm, toAddress: direction === "inbound" ? firm : other,
      subject, body, sentAt, source: "manual", createdById: me.id,
    }).run();
    audit(tx, me, "create", "matter", matterId, `Logged ${direction === "inbound" ? "a received" : "a sent"} email "${subject}" (${direction === "inbound" ? "from" : "to"} ${other}) on ${m.number}`);
  });
  revalidatePath(`/matters/${matterId}`);
  return { ok: true, attempt: Date.now() };
}
