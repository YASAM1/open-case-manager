import { and, gte, isNull, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { getDashboard, monthRange, NOT_RECORDED } from "@/lib/dashboard";
import { averageCaseValue, channelEconomics, costByType, firmMetrics, prevMonth, signedMatters, spend } from "@/lib/metrics";
import { getSetting } from "@/lib/settings";

// Marketing Overview (F109). Everything is built from the same helpers as the dashboard, so the numbers match.
export type MonthPoint = { month: string; label: string; spend: number; leads: number; signed: number; cpa: number | null; fees: number };

const leadsIn = (month: string) => {
  const { start, end } = monthRange(month);
  return db.select({ id: schema.lead.id }).from(schema.lead)
    .where(and(isNull(schema.lead.archivedAt), gte(schema.lead.createdAt, start), lt(schema.lead.createdAt, end))).all().length;
};

export function monthSeries(month: string, n = 12): MonthPoint[] {
  const avg = averageCaseValue();
  const out: MonthPoint[] = [];
  let m = month;
  for (let i = 0; i < n; i++) {
    const signed = signedMatters(m);
    const sp = spend(m).total;
    out.unshift({
      month: m, label: monthRange(m).start.toLocaleDateString("en-US", { month: "short" }),
      spend: sp, leads: leadsIn(m), signed: signed.length,
      cpa: signed.length && sp ? Math.round(sp / signed.length) : null, // same rule as the dashboard's cost per signed case
      fees: signed.reduce((t, x) => t + (avg[x.caseType] ?? 0), 0),
    });
    m = prevMonth(m);
  }
  return out;
}

export function budgetCents(): number | null {
  const v = Number(getSetting("marketing_budget_cents"));
  return Number.isInteger(v) && v > 0 ? v : null;
}

export function marketingOverview(month: string, now = new Date()) {
  const series = monthSeries(month);
  const cur = series[series.length - 1], prev = series[series.length - 2];
  const fm = firmMetrics(month);
  const d = getDashboard(month);
  const economics = channelEconomics(month, d.channels);
  const sp = spend(month);

  const byChannel = [...sp.byChannel.entries()].filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).map(([channel, cents]) => ({ channel, cents }));
  const signedBy = d.channels.filter((c) => c.signed > 0).map((c) => ({ channel: c.channel, signed: c.signed }));
  const perDollar = economics.filter((e) => e.spend > 0).map((e) => ({ channel: e.channel, perDollar: e.fees / e.spend, fees: e.fees, spend: e.spend }))
    .sort((a, b) => b.perDollar - a.perDollar);
  const free = economics.filter((e) => e.spend === 0 && e.fees > 0 && e.channel !== NOT_RECORDED).sort((a, b) => b.fees - a.fees);

  // Cost per signed case by matter type, last 6 months (null where no spend can be tied to a type).
  const cpaTrend = series.slice(-6).map((p) => {
    const rows = costByType(p.month).rows;
    return { label: p.label, pi: rows.find((r) => r.type === "pi")?.cpa ?? null, family: rows.find((r) => r.type === "family")?.cpa ?? null };
  });

  // Budget pace: share of the month elapsed (the whole month for past months).
  const { start, end } = monthRange(month);
  const elapsed = now >= end ? 1 : now <= start ? 0 : (now.getTime() - start.getTime()) / (end.getTime() - start.getTime());
  const daysLeft = now >= end ? 0 : Math.ceil((end.getTime() - Math.max(now.getTime(), start.getTime())) / 86_400_000) - 1;
  const budget = budgetCents();

  return {
    series, cur, prev, fm, byChannel, signedBy, perDollar, free, cpaTrend,
    budget: { cents: budget, spent: sp.total, elapsed, daysLeft },
    signedPi: fm.signedPi, signedFamily: fm.signedFamily,
  };
}
