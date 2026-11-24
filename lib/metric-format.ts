// Client-safe pieces of the Marketing metrics (F110): keys, types and formatting. No database access here.
export const METRIC_KEYS = ["spend", "leads", "signed", "cpa", "fees", "close_rate", "avg_value", "ltv_cac", "cost_per_lead", "contact_rate", "speed_to_call", "days_to_sign", "fees_per_dollar"] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];
export const DEFAULT_METRICS: MetricKey[] = ["spend", "leads", "signed", "cpa", "fees"];
export const MAX_METRICS = 5;

export type Kind = "money" | "count" | "pct" | "ratio" | "days";
export type Metric = {
  key: MetricKey; label: string; hint?: string; kind: Kind;
  value: number | null; display: string; // display = formatted current value ("—" when there's no data)
  series: (number | null)[]; // last 12 months, oldest first
  delta?: { text: string; good: boolean } | null; sub?: string; // sub = plain note when there's no delta
};

export const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const compactMoney = (c: number) => (c >= 100_000_00 ? `$${Math.round(c / 100_000)}k` : c >= 10_000_00 ? `$${(c / 100_000).toFixed(1)}k` : money(c));
export function formatKind(kind: Kind, v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "—";
  if (kind === "money") return compactMoney(v);
  if (kind === "pct") return `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;
  if (kind === "ratio") return `${v >= 10 ? Math.round(v) : v.toFixed(1)}×`;
  if (kind === "days") return v.toFixed(1);
  return String(Math.round(v));
}

