import { and, eq, isNull, like } from "drizzle-orm";
import { db, schema } from "@/db";
import { billsHourly } from "@/lib/fees";

// Demo time and invoices (made-up) for the last few months, so the Admin performance view (F093) and the
// unpaid-invoice aging (F094) have something to show. Safe to run more than once: it does nothing if demo
// time already exists. Run with `npx tsx scripts/seed-performance.ts`; `npm run seed` also calls it.
//
// - Attorneys log billable time on their own matters every weekday (current month up to yesterday + 4 months back).
// - Each hourly matter is invoiced on the 3rd of the next month for the previous month's time. Some lines are
//   written down (realization below 100%). Most invoices are paid ~3 weeks later; a few are left unpaid at
//   different ages.
// - Current-month time stays unbilled, so "Prepare invoice" still has work to pick up.
const DAILY_TENTHS: Record<string, number> = { u_masai: 50, u_renee: 60, u_jordan: 58 };
const TASKS = ["Review file and update notes", "Client call", "Draft correspondence", "Research", "Prepare for hearing", "Review records", "Negotiation call", "Draft discovery responses"];

const ymd = (d: Date) => d.toLocaleDateString("en-CA");
const rand = (seed: number) => { const x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); };

export function seedDemoPerformance(now = new Date()): string {
  if (db.select({ id: schema.timeEntry.id }).from(schema.timeEntry).where(like(schema.timeEntry.id, "demo-te-%")).get()) return "Demo time already present.";
  const matters = db.select().from(schema.matter).where(isNull(schema.matter.archivedAt)).all();
  const people = db.select().from(schema.user).all();
  const who = new Map(people.map((p) => [p.id, p.name]));
  let entries = 0, invoices = 0, seq = 0;

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (let back = 4; back >= 0; back--) {
    const first = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const last = back === 0 ? new Date(today.getTime() - 86_400_000) : new Date(now.getFullYear(), now.getMonth() - back + 1, 0);
    for (const [userId, perDay] of Object.entries(DAILY_TENTHS)) {
      const own = matters.filter((m) => m.attorneyId === userId && m.openedOn <= ymd(last));
      if (!own.length) continue;
      for (let d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) {
        if (d.getDay() === 0 || d.getDay() === 6) continue;
        const day = Math.round(perDay * (0.75 + 0.5 * rand(d.getTime() / 86_400_000 + userId.length)));
        const split = Math.max(1, Math.round(day * (0.35 + 0.3 * rand(d.getDate() * 7 + back))));
        [split, day - split].forEach((tenths, k) => {
          if (tenths <= 0) return;
          const open = own.filter((o) => o.openedOn <= ymd(d));
          if (!open.length) return;
          const m = open[Math.floor(rand(d.getTime() / 1e7 + k + seq) * open.length)];
          db.insert(schema.timeEntry).values({
            id: `demo-te-${++seq}`, matterId: m.id, userId, date: ymd(d), tenths, billable: true, source: "manual",
            description: TASKS[Math.floor(rand(seq) * TASKS.length)],
          }).run();
          entries++;
        });
      }
    }
  }

  // Invoices for past months' time on hourly matters, oldest first so numbers follow issue dates among the demo rows.
  const hourly = matters.filter((m) => billsHourly(m.feeType) && m.hourlyRateCents != null);
  const nextNumber = () => {
    const year = now.getFullYear();
    const n = db.select({ number: schema.invoice.number }).from(schema.invoice).where(like(schema.invoice.number, `INV-${year}-%`)).all()
      .reduce((max, r) => Math.max(max, Number(r.number.split("-")[2])), 0) + 1;
    return `INV-${year}-${String(n).padStart(4, "0")}`;
  };
  for (let back = 4; back >= 1; back--) {
    const worked = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const month = ymd(worked).slice(0, 7);
    const issued = new Date(now.getFullYear(), now.getMonth() - back + 1, 3);
    const batch = hourly
      .map((m) => ({ m, rows: db.select().from(schema.timeEntry)
        .where(and(eq(schema.timeEntry.matterId, m.id), like(schema.timeEntry.date, `${month}-%`), like(schema.timeEntry.id, "demo-te-%"))).all() }))
      .filter((b) => b.rows.length);
    batch.forEach(({ m, rows }, mi) => {
      const rate = m.hourlyRateCents!;
      const id = crypto.randomUUID();
      const lines = rows.map((e, i) => {
        const full = Math.round((e.tenths * rate) / 10);
        return { id: crypto.randomUUID(), invoiceId: id, timeEntryId: e.id, date: e.date, timekeeper: who.get(e.userId) ?? "", description: e.description,
          tenths: e.tenths, rateCents: rate, amountCents: i % 6 === 5 ? Math.round(full * 0.6) : full, position: i };
      });
      const total = lines.reduce((s, l) => s + l.amountCents, 0);
      const due = new Date(issued); due.setDate(due.getDate() + 30);
      // The newest batch (issued this month) is half paid; each older batch has one invoice left unpaid.
      const unpaid = back === 1 ? mi % 2 === 1 : mi === batch.length - 1;
      const paidAt = new Date(issued); paidAt.setDate(paidAt.getDate() + 14 + (mi % 3) * 4);
      const paid = !unpaid && paidAt <= now;
      db.transaction((tx) => {
        tx.insert(schema.invoice).values({
          id, number: nextNumber(), matterId: m.id, status: paid ? "paid" : "sent", issuedOn: ymd(issued), dueOn: ymd(due), totalCents: total,
          createdById: m.attorneyId, sentAt: issued, sentById: m.attorneyId, paidAt: paid ? paidAt : null, paidById: paid ? "u_masai" : null,
          createdAt: issued, updatedAt: paid ? paidAt : issued, // dated to the issue date, not the day the seed ran
        }).run();
        tx.insert(schema.invoiceLine).values(lines).run();
        for (const e of rows) tx.update(schema.timeEntry).set({ invoiceId: id }).where(eq(schema.timeEntry.id, e.id)).run();
      });
      invoices++;
    });
  }
  return `Added ${entries} demo time entries and ${invoices} demo invoices.`;
}

if (process.argv[1]?.endsWith("seed-performance.ts")) console.log(seedDemoPerformance());
