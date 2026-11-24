import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { db, schema } from "@/db";

// Agents and People (F113). Built only from work records the app already keeps: tasks, time entries, audit-log rows,
// AI runs, drafts, conflict checks and invoices. No screen capture, keystroke logging or idle tracking — "Away" just
// means no work record today.
export type Status = "running" | "working" | "waiting" | "away";
export const STATUS_LABEL: Record<Status, string> = { running: "Running", working: "Working", waiting: "Waiting on a human", away: "Away" };

export type PersonCard = { kind: "person"; id: string; name: string; title: string; initials: string; color: string; role: string;
  status: Status; activity: string; tasksDone: number; hours: number; reports: number; managerId: string | null };
export type AgentCard = { kind: "agent"; id: AgentId; name: string; subtitle: string; status: Status; activity: string; runs: number; toReview: number };
export type AgentId = "case-manager" | "intake" | "conflict" | "drafting" | "billing";

const short = (name: string) => name.replace(/^In re Marriage of /, "").replace(/ custody.*| dissolution.*| · .*/i, "").split(/\s+v\.?\s+/)[0];

export function todayRange(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return { start, end: new Date(start.getTime() + 86_400_000), iso: start.toLocaleDateString("en-CA") };
}

// viewerSeesDetails=false (paralegals): other people's activity shows only a matter + action or "Active today",
// never audit-log text, which can include amounts paralegals may not see.
export function firmView(now = new Date(), viewer?: { id: string; seesDetails: boolean }) {
  const { start, end, iso } = todayRange(now);
  const today = <T extends { getTime(): number } | null>(d: T) => !!d && d.getTime() >= start.getTime() && d.getTime() < end.getTime();

  const users = db.select().from(schema.user).all();
  const matters = db.select({ id: schema.matter.id, name: schema.matter.name, attorneyId: schema.matter.attorneyId, paralegalId: schema.matter.paralegalId, archivedAt: schema.matter.archivedAt }).from(schema.matter).all();
  const matterName = new Map(matters.map((m) => [m.id, short(m.name)]));
  const tasks = db.select().from(schema.task).all();
  const time = db.select().from(schema.timeEntry).where(eq(schema.timeEntry.date, iso)).all();
  const audits = db.select().from(schema.auditLog).where(and(gte(schema.auditLog.at, start), lt(schema.auditLog.at, end))).all();
  const runs = db.select().from(schema.aiRun).where(and(gte(schema.aiRun.createdAt, start), lt(schema.aiRun.createdAt, end))).all();
  const drafts = db.select().from(schema.aiDraft).all();
  const checks = db.select().from(schema.conflictCheck).all();
  const draftInvoices = db.select().from(schema.invoice).where(eq(schema.invoice.status, "draft")).all();

  // --- People (attorneys and paralegals). The org tree: admin at the top, attorneys report to the admin, each
  // paralegal reports to the attorney whose matters they're on most.
  const admin = users.find((u) => u.role === "admin") ?? null;
  const managerOf = (u: (typeof users)[number]): string | null => {
    if (u.role === "admin") return null;
    if (u.role === "attorney") return admin?.id ?? null;
    const tally = new Map<string, number>();
    for (const m of matters) if (m.paralegalId === u.id && !m.archivedAt) tally.set(m.attorneyId, (tally.get(m.attorneyId) ?? 0) + 1);
    return [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? admin?.id ?? null;
  };
  const people: PersonCard[] = users
    .sort((a, b) => ["admin", "attorney", "paralegal"].indexOf(a.role) - ["admin", "attorney", "paralegal"].indexOf(b.role) || a.name.localeCompare(b.name))
    .map((u) => {
      const done = tasks.filter((t) => t.completedById === u.id && today(t.completedAt));
      const tenths = time.filter((e) => e.userId === u.id).reduce((n, e) => n + e.tenths, 0);
      // Latest work record today -> what they're on.
      const records = [
        ...done.map((t) => ({ at: t.completedAt!, label: `${matterName.get(t.matterId) ?? "Matter"} · ${t.title}` })),
        ...time.filter((e) => e.userId === u.id).map((e) => ({ at: e.updatedAt ?? e.createdAt, label: `${matterName.get(e.matterId) ?? "Matter"} · time` })),
        ...audits.filter((a) => a.userId === u.id).map((a) => ({ at: a.at, label: a.entityType === "matter" && matterName.get(a.entityId) ? `${matterName.get(a.entityId)} · ${a.action}` : viewer && !viewer.seesDetails && viewer.id !== u.id ? "Active today" : a.summary })),
      ].sort((a, b) => b.at.getTime() - a.at.getTime());
      return {
        kind: "person", id: u.id, name: u.name, title: u.title, initials: u.initials, color: u.avatarColor, role: u.role,
        status: records.length ? "working" : "away", activity: records[0]?.label ?? "No activity recorded today",
        tasksDone: done.length, hours: tenths / 10, reports: 0, managerId: managerOf(u),
      } satisfies PersonCard;
    });
  for (const p of people) if (p.managerId) { const m = people.find((x) => x.id === p.managerId); if (m) m.reports++; }

  // --- Agents (what the AI and the app's automatic checks did today).
  const staffName = (role: string) => users.filter((u) => u.role === role).map((u) => u.name.split(" ")[0] + (u.name.split(" ")[1] ? ` ${u.name.split(" ")[1][0]}.` : "")).join(", ");
  const statusOf = (running: number, review: number, ran: number): Status => (running ? "running" : review ? "waiting" : ran ? "working" : "away");
  const latest = <T,>(xs: T[], at: (x: T) => Date) => [...xs].sort((a, b) => at(b).getTime() - at(a).getTime())[0];

  const intakeRuns = runs.filter((r) => r.kind === "email_readout" || r.kind === "form_readout");
  const lastIntake = latest(intakeRuns, (r) => r.createdAt);
  const checksToday = checks.filter((c) => today(c.createdAt));
  const pendingConflicts = checks.filter((c) => c.decision === "potential" && !c.approvedAt);
  const draftRuns = runs.filter((r) => r.kind === "demand_outline" || r.kind === "client_update");
  const running = drafts.filter((d) => d.status === "drafting");
  const reviewDrafts = drafts.filter((d) => d.status === "needs_review");
  const lastDraft = latest(reviewDrafts.length ? reviewDrafts : drafts.filter((d) => today(d.updatedAt)), (d) => d.updatedAt);
  const invoicesToday = db.select({ id: schema.invoice.id }).from(schema.invoice).where(and(gte(schema.invoice.createdAt, start), lt(schema.invoice.createdAt, end))).all().length;

  const sub: AgentCard[] = [
    { kind: "agent", id: "intake", name: "Intake", subtitle: `Checked by ${staffName("paralegal") || "paralegals"}`, runs: intakeRuns.length, toReview: 0,
      status: statusOf(0, 0, intakeRuns.length), activity: lastIntake ? `${lastIntake.action}${lastIntake.outcome === "Flagged" ? " · flagged" : ""}` : "No intake today" },
    { kind: "agent", id: "conflict", name: "Conflict check", subtitle: "Checked by attorneys", runs: checksToday.length, toReview: pendingConflicts.length,
      status: statusOf(0, pendingConflicts.length, checksToday.length),
      activity: pendingConflicts[0] ? `Possible match: ${(JSON.parse(pendingConflicts[0].hits) as { name: string }[])[0]?.name ?? "see check"}` : checksToday.length ? "All clear" : "No checks today" },
    { kind: "agent", id: "drafting", name: "Drafting", subtitle: "Checked by attorneys", runs: draftRuns.length, toReview: reviewDrafts.length,
      status: statusOf(running.length, reviewDrafts.length, draftRuns.length),
      activity: running[0] ? `Drafting · ${matterName.get(running[0].matterId) ?? "matter"}` : lastDraft ? `${matterName.get(lastDraft.matterId) ?? "Matter"} · ${lastDraft.title.replace(/^Draft /, "")}` : "No drafts today" },
    { kind: "agent", id: "billing", name: "Billing", subtitle: `Checked by ${admin ? `${admin.name.split(" ")[0]} ${admin.name.split(" ")[1]?.[0] ?? ""}.` : "admins"}`, runs: invoicesToday, toReview: draftInvoices.length,
      status: statusOf(0, draftInvoices.length, invoicesToday), activity: draftInvoices.length ? `${draftInvoices.length} draft ${draftInvoices.length === 1 ? "invoice" : "invoices"} to send` : "Nothing waiting" },
  ];
  const otherRuns = runs.length - intakeRuns.length - draftRuns.length; // questions, search, suggestions
  const toReview = sub.reduce((n, a) => n + a.toReview, 0);
  const totalRuns = sub.reduce((n, a) => n + a.runs, 0) + otherRuns;
  const caseManager: AgentCard = {
    kind: "agent", id: "case-manager", name: "Case Manager", subtitle: `Lead agent · ${sub.length} agents`, runs: totalRuns, toReview,
    status: statusOf(running.length, toReview, totalRuns),
    activity: running.length ? `${running.length} ${running.length === 1 ? "draft" : "drafts"} in progress` : toReview ? `${toReview} waiting for review` : totalRuns ? "Idle · all caught up" : "No runs today",
  };

  // Oldest item waiting on a human.
  const waitingSince = [...reviewDrafts.map((d) => d.updatedAt), ...pendingConflicts.map((c) => c.createdAt), ...draftInvoices.map((i) => i.createdAt)]
    .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
  const dueToday = tasks.filter((t) => t.dueDate === iso);
  const reviewedToday = drafts.filter((d) => today(d.reviewedAt));

  return {
    people, caseManager, sub,
    strip: {
      runs: totalRuns, runningNow: running.length,
      waiting: toReview, oldestMs: waitingSince ? now.getTime() - waitingSince.getTime() : null,
      tasksDone: tasks.filter((t) => today(t.completedAt)).length, dueToday: dueToday.length,
      hours: time.reduce((n, e) => n + e.tenths, 0) / 10, hoursPeople: new Set(time.map((e) => e.userId)).size,
      approved: reviewedToday.filter((d) => d.status === "approved").length, sentBack: reviewedToday.filter((d) => d.status === "rejected").length,
    },
  };
}

// Sidebar count for "Agents and People": everything waiting on a human.
export function waitingOnHuman(): number {
  const drafts = db.select({ id: schema.aiDraft.id }).from(schema.aiDraft).where(eq(schema.aiDraft.status, "needs_review")).all().length;
  const conflicts = db.select({ id: schema.conflictCheck.id }).from(schema.conflictCheck).where(and(eq(schema.conflictCheck.decision, "potential"), isNull(schema.conflictCheck.approvedAt))).all().length;
  const invoices = db.select({ id: schema.invoice.id }).from(schema.invoice).where(eq(schema.invoice.status, "draft")).all().length;
  return drafts + conflicts + invoices;
}
