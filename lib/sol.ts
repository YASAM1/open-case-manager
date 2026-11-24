// Statute of limitations helpers (F125). These are starting points only; an attorney must confirm.
export const SOL_LABEL = "Statute of limitations";
export const SOL_WARN_DAYS = 90;

// Incident date + 2 years, or + 6 months when a government entity is a defendant.
export function suggestSol(incidentDate: string | null | undefined, governmentDefendant: boolean): string | null {
  if (!incidentDate || !/^\d{4}-\d{2}-\d{2}$/.test(incidentDate)) return null;
  const [y, m, d] = incidentDate.split("-").map(Number);
  const out = governmentDefendant ? new Date(y, m - 1 + 6, d) : new Date(y + 2, m - 1, d);
  return out.toLocaleDateString("en-CA");
}

export const solRuleText = (gov: boolean) => (gov ? "6 months from the incident (government defendant)" : "2 years from the incident");

type SolInput = { caseType: string; stage: string; incidentDate: string | null; solDate: string | null; solStatus: "suggested" | "confirmed" | null };
export type SolBadge = { label: string; tone: "danger" | "warn"; kind: "missing" | "passed" | "soon" | "unconfirmed" };

export function daysUntil(date: string, today: string) {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
}

// One badge for list, board and detail. Personal Injury only; closed matters show nothing.
export function solBadge(m: SolInput, today: string): SolBadge | null {
  if (m.caseType !== "pi" || m.stage === "Closed") return null;
  if (!m.solDate) return m.incidentDate ? { label: "Needs SOL date", tone: "warn", kind: "unconfirmed" } : { label: "Incident date missing", tone: "warn", kind: "missing" };
  const days = daysUntil(m.solDate, today);
  if (days < 0) return { label: "SOL passed", tone: "danger", kind: "passed" };
  if (days <= SOL_WARN_DAYS) return { label: `SOL in ${days} ${days === 1 ? "day" : "days"}`, tone: days <= 30 ? "danger" : "warn", kind: "soon" };
  if (m.solStatus !== "confirmed") return { label: "Needs SOL confirmation", tone: "warn", kind: "unconfirmed" };
  return null;
}
