import { getDashboard } from "@/lib/dashboard";
import { monthSeries, budgetCents } from "@/lib/marketing";
import { averageCaseValue, costByType, prevMonth } from "@/lib/metrics";
import { getSetting } from "@/lib/settings";
import { DEFAULT_METRICS, MAX_METRICS, METRIC_KEYS, compactMoney, formatKind, money, type Kind, type Metric, type MetricKey } from "@/lib/metric-format";

export { DEFAULT_METRICS, MAX_METRICS, METRIC_KEYS, type Metric, type MetricKey };

// F110: every metric the Marketing top row can show. Five are shown (default below); the person's choice is
// saved per user in app_setting "marketing_metrics:<userId>". All values come from the same helpers as the dashboard.


export function savedMetrics(userId: string): MetricKey[] {
  try {
    const v = JSON.parse(getSetting(`marketing_metrics:${userId}`) ?? "null");
    if (Array.isArray(v)) {
      const keys = v.filter((k): k is MetricKey => (METRIC_KEYS as readonly string[]).includes(k));
      if (keys.length) return [...new Set(keys)].slice(0, MAX_METRICS);
    }
  } catch { /* fall through to the default */ }
  return DEFAULT_METRICS;
}

export function buildMetrics(month: string): { metrics: Record<MetricKey, Metric>; labels: string[]; signedSeries: number[]; prevLabel: string } {
  const pts = monthSeries(month);
  const dash = pts.map((p) => getDashboard(p.month));
  const cbt = pts.map((p) => costByType(p.month).rows);
  const avg = averageCaseValue();
  const labels = pts.map((p) => p.label);
  const last = pts.length - 1;
  const prevLabel = labels[last - 1] ?? prevMonth(month);
  const budget = budgetCents();

  const ratio = (a: number, b: number) => (b ? a / b : null);
  const make = (key: MetricKey, label: string, kind: Kind, series: (number | null)[], opts: Partial<Metric> & { lowerIsBetter?: boolean } = {}): Metric => {
    const v = series[last] ?? null, p = series[last - 1] ?? null;
    let delta: Metric["delta"] = null;
    if (opts.delta === undefined && v !== null && p !== null && p !== 0 && kind !== "ratio") {
      const better = opts.lowerIsBetter ? v <= p : v >= p;
      const arrow = v >= p ? "▲" : "▼";
      delta = kind === "money" ? { text: `${arrow} ${money(Math.abs(v - p))}`, good: better }
        : kind === "pct" ? { text: `${arrow} ${Math.abs(Math.round((v - p) * 100))} pts`, good: better }
        : { text: `${arrow} ${Math.abs(Math.round(((v - p) / p) * 100))}%`, good: better };
    }
    const { lowerIsBetter: _ignored, ...rest } = opts;
    void _ignored;
    return { key, label, kind, value: v, display: formatKind(kind, v), series, delta, ...rest };
  };

  const ltvPi = cbt.map((rows) => { const r = rows.find((x) => x.type === "pi"); return r?.cpa && r.avgFee ? r.avgFee / r.cpa : null; });
  const ltvFam = cbt.map((rows) => { const r = rows.find((x) => x.type === "family"); return r?.cpa && r.avgFee ? r.avgFee / r.cpa : null; });
  const contacted = dash.map((d) => ratio(d.funnel[1].n, d.funnel[0].n));

  const metrics: Record<MetricKey, Metric> = {
    spend: make("spend", "Ad spend", "money", pts.map((p) => p.spend), { delta: null, sub: budget ? `${Math.round((pts[last].spend / budget) * 100)}% of budget` : pts[last].spend ? "no budget set" : "no spend yet" }),
    leads: make("leads", "Leads", "count", pts.map((p) => p.leads), { sub: `${pts[last - 1]?.leads ?? 0} in ${prevLabel}` }),
    signed: make("signed", "Signed cases", "count", pts.map((p) => p.signed), { delta: null, sub: `${dash[last].signedByType.pi} PI · ${dash[last].signedByType.family} Family` }),
    cpa: make("cpa", "Cost per signed case", "money", pts.map((p) => p.cpa), { lowerIsBetter: true, sub: pts[last].cpa === null ? "Needs spend and a signed case" : `no ${prevLabel} figure` }),
    fees: make("fees", "Est. fees signed", "money", pts.map((p) => p.fees), { delta: null, sub: pts[last].spend ? `$${Math.round(pts[last].fees / pts[last].spend)} per $1 spent` : "No ad spend" }),
    close_rate: make("close_rate", "Close rate", "pct", dash.map((d) => d.leadToSigned), { hint: "lead → signed", sub: "of this month's leads" }),
    avg_value: make("avg_value", "Avg case value by type", "money", pts.map(() => avg.pi), {
      delta: null, display: `PI ${avg.pi === null ? "—" : compactMoney(avg.pi)}`, sub: `Family ${avg.family === null ? "—" : compactMoney(avg.family)} · lifetime`,
    }),
    ltv_cac: make("ltv_cac", "LTV : CAC by type", "ratio", ltvPi, { delta: null, display: `PI ${formatKind("ratio", ltvPi[last])}`, sub: `Family ${formatKind("ratio", ltvFam[last])}` }),
    cost_per_lead: make("cost_per_lead", "Cost per lead", "money", pts.map((p) => (p.leads && p.spend ? Math.round(p.spend / p.leads) : null)), { lowerIsBetter: true, sub: "ad spend ÷ leads" }),
    contact_rate: make("contact_rate", "Contact rate", "pct", contacted, { sub: "leads contacted or further" }),
    speed_to_call: make("speed_to_call", "Speed to first call", "days", pts.map(() => null), { delta: null, sub: "First-call times aren't recorded yet" }),
    days_to_sign: make("days_to_sign", "Avg days to sign", "days", dash.map((d) => d.avgDaysToSign), { lowerIsBetter: true, sub: "lead created → matter opened" }),
    fees_per_dollar: make("fees_per_dollar", "Fees per $1 spent", "money", pts.map((p) => (p.spend ? Math.round((p.fees / p.spend) * 100) : null)), {
      delta: null, display: pts[last].spend ? `$${Math.round(pts[last].fees / pts[last].spend)}` : "—", sub: "est. fees signed ÷ ad spend",
    }),
  };
  return { metrics, labels, signedSeries: pts.map((p) => p.signed), prevLabel };
}
