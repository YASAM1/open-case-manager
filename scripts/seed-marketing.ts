import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

// Demo ad spend (made-up numbers) for the last 12 months on the firm's paid channels, so the dashboard and
// Marketing charts have history (F085/F086/F109). Safe to run more than once: months that already have spend
// are left alone. Run with `npx tsx scripts/seed-marketing.ts`; `npm run seed` also calls it.
const PLAN: Record<string, number> = { "Google Ads": 9800, "Meta ad": 3200, Facebook: 2400, Instagram: 1800, "Local search": 900 }; // dollars / month

export function seedDemoMarketing(now = new Date()): string {
  let added = 0;
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    if (db.select({ id: schema.adSpend.id }).from(schema.adSpend).where(eq(schema.adSpend.month, month)).get()) continue;
    for (const [channel, base] of Object.entries(PLAN)) {
      // A gentle seasonal wave so the 12-month chart isn't flat.
      const amount = Math.round(base * (0.85 + 0.25 * Math.sin((d.getMonth() + channel.length) / 2)) / 10) * 10;
      db.insert(schema.adSpend).values({ id: crypto.randomUUID(), month, channel, amountCents: amount * 100, source: "manual" }).run();
      added++;
    }
  }
  return added ? `Added ${added} demo ad-spend rows.` : "Demo ad spend already present.";
}

if (process.argv[1]?.endsWith("seed-marketing.ts")) console.log(seedDemoMarketing());
