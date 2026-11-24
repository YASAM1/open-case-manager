import { and, gte, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { monthRange } from "@/lib/dashboard";
import { aiCapCents, automationLimitCents } from "@/lib/settings";

// Admin → AI spend (F111). Costs are micro-dollars (ai_run.cost_micros); caps and limits are cents. ÷10,000 converts.
export const microsToCents = (m: number) => m / 10_000;

// Which feature a run belongs to (for "Spend by feature" and each person's top use).
export function featureOf(r: { kind: string; userId: string | null; draftId: string | null }): string {
  if (r.kind === "demand_outline" || r.kind === "client_update") return r.userId ? "Drafting" : "Workflow steps";
  if (r.kind === "question") return "Questions";
  if (r.kind === "search") return "Search";
  if (r.kind === "email_readout" || r.kind === "form_readout") return "Intake & email summaries";
  if (r.kind === "suggestions") return "Home suggestions";
  return "Other";
}

export const HOURS_PER_APPROVED_DRAFT = 0.5; // stated assumption for "Est. hours saved"

export function aiSpend(month: string, now = new Date()) {
  const { start, end } = monthRange(month);
  const runs = db.select().from(schema.aiRun).where(and(gte(schema.aiRun.createdAt, start), lt(schema.aiRun.createdAt, end))).all();
  const drafts = db.select({ id: schema.aiDraft.id, status: schema.aiDraft.status }).from(schema.aiDraft).all();
  const draftStatus = new Map(drafts.map((d) => [d.id, d.status]));
  const people = db.select().from(schema.user).all()
    .sort((a, b) => ["admin", "attorney", "paralegal"].indexOf(a.role) - ["admin", "attorney", "paralegal"].indexOf(b.role) || a.name.localeCompare(b.name));

  const capCents = aiCapCents();
  const totalMicros = runs.reduce((n, r) => n + r.costMicros, 0);
  const spentCents = microsToCents(totalMicros);

  // Month pace and forecast (straight-line from the days so far).
  const daysInMonth = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const isCurrent = now >= start && now < end;
  const dayNow = isCurrent ? now.getDate() : now >= end ? daysInMonth : 0;
  const elapsed = isCurrent ? (now.getTime() - start.getTime()) / (end.getTime() - start.getTime()) : now >= end ? 1 : 0;
  const forecastCents = elapsed > 0 ? spentCents / elapsed : 0;

  const rowFor = (id: string | null, name: string, title: string, initials: string, color: string, limitCents: number | null) => {
    const mine = runs.filter((r) => r.userId === id);
    const micros = mine.reduce((n, r) => n + r.costMicros, 0);
    const byFeature = new Map<string, number>();
    for (const r of mine) byFeature.set(featureOf(r), (byFeature.get(featureOf(r)) ?? 0) + r.costMicros);
    const top = [...byFeature.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return { id: id ?? "automation", name, title, initials, color, limitCents, spentCents: microsToCents(micros), runs: mine.length, share: totalMicros ? micros / totalMicros : 0, top };
  };
  const rows = [
    ...people.map((p) => rowFor(p.id, p.name, p.title, p.initials, p.avatarColor, p.aiLimitCents)),
    rowFor(null, "Automations", "Workflow steps · not a person", "↻", "", automationLimitCents()),
  ];
  const limitsTotal = rows.reduce((n, r) => n + (r.limitCents ?? 0), 0);

  const featureTotals = new Map<string, number>();
  for (const r of runs) featureTotals.set(featureOf(r), (featureTotals.get(featureOf(r)) ?? 0) + r.costMicros);
  const features = [...featureTotals.entries()].map(([feature, micros]) => ({ feature, cents: microsToCents(micros) })).sort((a, b) => b.cents - a.cents);

  const daily = Array.from({ length: daysInMonth }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), i + 1);
    const micros = runs.filter((r) => r.createdAt.getDate() === i + 1).reduce((n, r) => n + r.costMicros, 0);
    return { day: i + 1, cents: microsToCents(micros), weekend: d.getDay() === 0 || d.getDay() === 6, future: i + 1 > dayNow };
  });

  const reviewed = runs.map((r) => (r.draftId ? draftStatus.get(r.draftId) : null)).filter((s) => s === "approved" || s === "rejected");
  const approved = reviewed.filter((s) => s === "approved").length;

  return {
    capCents, spentCents, runs: runs.length, forecastCents, elapsed, daysLeft: Math.max(0, daysInMonth - dayNow), daysInMonth, dayNow,
    rows, limitsTotal, features, daily,
    avgCostCents: runs.length ? spentCents / runs.length : null,
    approvedRate: reviewed.length ? approved / reviewed.length : null,
    hoursSaved: approved * HOURS_PER_APPROVED_DRAFT,
    lastDay: new Date(start.getFullYear(), start.getMonth(), daysInMonth),
  };
}
