import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import PDFDocument from "pdfkit";
import { db, schema } from "@/db";

// Demo history for the seeded Morales matter (F051): a mix of every timeline item type, spread over the
// past six weeks. Safe to run more than once: it does nothing if the demo history is already there.
// Run on its own with `npx tsx scripts/seed-activity.ts`; `npm run seed` also calls it.
const MARKER = "Spoke with Elena Morales: she finished physical therapy and wants to move to a demand.";

function demoPdf(): Promise<Buffer> {
  const doc = new PDFDocument({ size: "LETTER", margins: { top: 72, bottom: 72, left: 72, right: 72 } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((r) => doc.on("end", () => r(Buffer.concat(chunks))));
  doc.fontSize(16).text("Emergency Department Visit Summary (demo)", { underline: true }).moveDown();
  doc.fontSize(11).text("Patient: Elena Morales").text("Facility: Riverside General Hospital (demo)").text("Visit: September 2, 2026").moveDown();
  doc.text("Chief complaint: neck and shoulder pain after a rear-end collision with a freight truck. X-rays negative for fracture. Diagnosed with cervical strain. Discharged with a referral to physical therapy.");
  doc.end();
  return done;
}

export async function seedDemoActivity(): Promise<string> {
  const m = db.select().from(schema.matter).where(eq(schema.matter.number, "PI-26-019")).get();
  if (!m) return "Demo activity skipped: matter PI-26-019 not found.";
  if (db.select({ id: schema.note.id }).from(schema.note).where(and(eq(schema.note.matterId, m.id), eq(schema.note.body, MARKER))).get()) {
    return "Demo activity already present on PI-26-019.";
  }
  const staff = Object.fromEntries(db.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).all().map((u) => [u.id, u]));
  const masai = staff.u_masai, jordan = staff.u_jordan, dev = staff.u_dev;
  if (!masai || !jordan || !dev) return "Demo activity skipped: seeded staff not found.";
  const ago = (days: number, hour = 10) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(hour, 15, 0, 0); return d; };

  const documentId = crypto.randomUUID();
  const rel = path.join("documents", documentId, "demo-er-summary.pdf");
  const pdf = await demoPdf();
  await mkdir(path.join(process.cwd(), "uploads", "documents", documentId), { recursive: true });
  await writeFile(path.join(process.cwd(), "uploads", rel), pdf);

  db.transaction((tx) => {
    const auditRow = (at: Date, who: { id: string; name: string }, summary: string) =>
      tx.insert(schema.auditLog).values({ at, userId: who.id, userName: who.name, action: "update", entityType: "matter", entityId: m.id, summary }).run();

    auditRow(ago(41, 9), jordan, `Moved ${m.number} on the board: stage Investigation → Treatment`);
    tx.insert(schema.automationRun).values({
      id: crypto.randomUUID(), matterId: m.id, stage: "Treatment", name: "Treatment checklist", tasksCreated: 3,
      trigger: "Moved to Treatment on the board by Jordan M.", createdAt: ago(41, 9),
    }).run();
    tx.insert(schema.emailMessage).values({
      id: crypto.randomUUID(), matterId: m.id, direction: "inbound", fromAddress: "elena.morales@example.com", toAddress: "office@masaiandmasai.example",
      subject: "PT schedule and ER paperwork", body: "Hi, I start physical therapy next Monday, twice a week for six weeks. I attached the ER paperwork they gave me. Thank you, Elena",
      sentAt: ago(34, 16), source: "manual", createdById: dev.id,
    }).run();
    tx.insert(schema.document).values({ id: documentId, matterId: m.id, title: "Morales ER visit summary.pdf", createdById: dev.id, createdAt: ago(33, 11), updatedAt: ago(33, 11) }).run();
    tx.insert(schema.documentVersion).values({
      id: crypto.randomUUID(), documentId, version: 1, fileName: "Morales ER visit summary.pdf", mimeType: "application/pdf",
      sizeBytes: pdf.length, storedPath: rel, uploadedById: dev.id, createdAt: ago(33, 11),
    }).run();
    tx.insert(schema.note).values({
      id: crypto.randomUUID(), matterId: m.id, authorId: dev.id, createdAt: ago(26, 14), updatedAt: ago(26, 14),
      body: "Requested the itemized billing ledger from Riverside General. They said 10 business days.",
    }).run();
    tx.insert(schema.aiDraft).values({
      id: crypto.randomUUID(), matterId: m.id, kind: "records_summary", title: "Summarize medical records", status: "approved",
      inputs: JSON.stringify(["Morales ER visit summary.pdf", "Matter facts"]),
      content: JSON.stringify({
        sections: [
          { heading: "Emergency visit", detail: "Seen at Riverside General on Sep 2, 2026 for neck and shoulder pain after a rear-end collision; X-rays negative; cervical strain." },
          { heading: "Follow-up", detail: "Referred to physical therapy, six weeks, twice a week." },
        ],
        checks: ["Confirm the PT discharge date with the provider."],
      }),
      model: "claude-opus-5-5", reviewedById: jordan.id, reviewedAt: ago(19, 15), createdAt: ago(19, 12), updatedAt: ago(19, 15),
    }).run();
    auditRow(ago(12, 10), masai, `Moved ${m.number} on the board: stage Treatment → Negotiation`);
    tx.insert(schema.emailMessage).values({
      id: crypto.randomUUID(), matterId: m.id, direction: "outbound", fromAddress: "office@masaiandmasai.example", toAddress: "jpike@pikehale.test",
      subject: "Morales v. Keystone Freight: records received", body: "Counsel, we have received Ms. Morales's treatment records and will send our demand package shortly.",
      sentAt: ago(9, 11), source: "manual", createdById: masai.id,
    }).run();
    tx.insert(schema.note).values({ id: crypto.randomUUID(), matterId: m.id, authorId: masai.id, body: MARKER, createdAt: ago(5, 15), updatedAt: ago(5, 15) }).run();
  });
  return "Added demo activity to PI-26-019 (notes, a document, emails, stage changes, an automation and an AI step).";
}

if (process.argv[1]?.endsWith("seed-activity.ts")) seedDemoActivity().then((msg) => console.log(msg));
