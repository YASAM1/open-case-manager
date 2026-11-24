import { formatMoney } from "@/lib/format";

// Fee arrangements (F127). Safe to import on the client.
export const FEE_TYPES = { contingency: "Contingency", hourly: "Hourly", flat: "Flat fee", flat_hourly: "Flat fee + hourly" } as const;
export type FeeType = keyof typeof FEE_TYPES;
export const SUIT_STAGE = "Litigation"; // a PI matter in Litigation has had suit filed

type FeeFields = { feeType: FeeType | null; contingencyPct: number | null; contingencySuitPct: number | null; flatFeeCents: number | null; hourlyRateCents: number | null; stage?: string };

const pct = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}%`;
const money = (c: number) => formatMoney(c);

// The arrangement in plain words, e.g. "Contingency 33%, 40% if suit is filed" or "Flat $4,500 + hourly $325/h".
export function describeFee(f: FeeFields): string {
  switch (f.feeType) {
    case "contingency":
      if (f.contingencyPct == null) return "Contingency (percentage not set)";
      return `Contingency ${pct(f.contingencyPct)}${f.contingencySuitPct != null ? `, ${pct(f.contingencySuitPct)} if suit is filed` : ""}`;
    case "hourly": return f.hourlyRateCents != null ? `Hourly ${money(f.hourlyRateCents)}/h` : "Hourly (rate not set)";
    case "flat": return f.flatFeeCents != null ? `Flat fee ${money(f.flatFeeCents)}` : "Flat fee (amount not set)";
    case "flat_hourly": return `Flat ${f.flatFeeCents != null ? money(f.flatFeeCents) : "(amount not set)"} + hourly ${f.hourlyRateCents != null ? `${money(f.hourlyRateCents)}/h` : "(rate not set)"}`;
    default: return "Not set";
  }
}

// The contingency percentage that applies right now: the higher one once the matter is in Litigation.
export function currentContingency(f: FeeFields): { pct: number; suit: boolean } | null {
  if (f.feeType !== "contingency" || f.contingencyPct == null) return null;
  const suit = f.stage === SUIT_STAGE && f.contingencySuitPct != null;
  return { pct: suit ? f.contingencySuitPct! : f.contingencyPct, suit };
}

export const billsHourly = (t: FeeType | null) => t === "hourly" || t === "flat_hourly";
