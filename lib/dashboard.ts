import { and, isNull, like } from "drizzle-orm";
import { db, schema } from "@/db";
import { CLOSED_STAGE } from "@/lib/domain";

export const NOT_RECORDED = "Not recorded";

// "2026-11" → local-time [start, end) for the month, plus a label.
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 1);
  return { start, end, label: start.toLocaleDateString("en-US", { month: "long", year: "numeric" }) };
}

export function currentMonth(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function recentMonths(n = 12, now = new Date()) {
  return Array.from({ length: n }, (_, i) => currentMonth(new Date(now.getFullYear(), now.getMonth() - i, 1)));
}

// Lead channels (F087/F088): leads created this month and matters opened this month, both by referral source.
// A converted lead's matter is one matter, so it counts once under Signed (F122).
export function getDashboard(month: string) {
  const { start, end } = monthRange(month);
  const leads = db.select().from(schema.lead).where(isNull(schema.lead.archivedAt)).all()
    .filter((l) => l.createdAt >= start && l.createdAt < end);
  const signedMatters = db.select().from(schema.matter)
    .where(and(isNull(schema.matter.archivedAt), like(schema.matter.openedOn, `${month}-%`))).all();
  const openMatters = db.select({ stage: schema.matter.stage }).from(schema.matter).where(isNull(schema.matter.archivedAt)).all()
    .filter((m) => m.stage !== CLOSED_STAGE).length;

  const rows = new Map<string, { channel: string; leads: number; signed: number }>();
  const row = (k: string | null) => {
    const key = k || NOT_RECORDED;
    if (!rows.has(key)) rows.set(key, { channel: key, leads: 0, signed: 0 });
    return rows.get(key)!;
  };
  for (const l of leads) row(l.referralSource).leads++;
  for (const m of signedMatters) row(m.referralSource).signed++;
  const channels = [...rows.values()].sort((a, b) =>
    Number(a.channel === NOT_RECORDED) - Number(b.channel === NOT_RECORDED) || b.signed - a.signed || b.leads - a.leads || a.channel.localeCompare(b.channel));

  // Funnel over this month's leads. Converted or Engaged = signed.
  const signedLead = (l: (typeof leads)[number]) => !!l.convertedMatterId || l.status === "Engaged";
  const qualified = leads.filter((l) => signedLead(l) || l.status === "Qualified");
  const contacted = leads.filter((l) => signedLead(l) || l.status === "Qualified" || l.status === "Contacted");
  const signed = leads.filter(signedLead);
  const matterOpened = new Map(db.select({ id: schema.matter.id, openedOn: schema.matter.openedOn }).from(schema.matter).all().map((m) => [m.id, m.openedOn]));
  const days = signed
    .map((l) => (l.convertedMatterId ? matterOpened.get(l.convertedMatterId) : null))
    .map((opened, i) => (opened ? (Date.parse(opened) - new Date(signed[i].createdAt).setHours(0, 0, 0, 0)) / 86_400_000 : null))
    .filter((d): d is number => d !== null);

  return {
    channels,
    totals: { leads: leads.length, signed: signedMatters.length },
    signedByType: { pi: signedMatters.filter((m) => m.caseType === "pi").length, family: signedMatters.filter((m) => m.caseType === "family").length },
    openMatters,
    funnel: [
      { label: "Leads", n: leads.length },
      { label: "Contacted", n: contacted.length },
      { label: "Qualified", n: qualified.length },
      { label: "Signed", n: signed.length },
    ],
    leadToSigned: leads.length ? signed.length / leads.length : null,
    avgDaysToSign: days.length ? days.reduce((a, b) => a + Math.max(0, b), 0) / days.length : null,
  };
}
