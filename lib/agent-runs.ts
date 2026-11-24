import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import type { DraftContent } from "@/lib/ai/steps";
import { firmView, todayRange } from "@/lib/agents-people";
import { formatMoney } from "@/lib/format";

// Case Manager drill-in (F114). Every item and every step comes from stored records. Only times the database knows
// are shown (start and finish); intermediate steps carry no invented timestamps.
export type WorkItem = {
  key: string; // "draft:<id>" | "conflict:<id>" | "invoice:<id>" | "run:<id>"
  title: string; agent: "Drafting" | "Conflict check" | "Billing" | "Intake" | "Case Manager";
  state: "review" | "running" | "done"; waitingOn: string | null; since: Date;
};
export type Step = { at: string | null; agent: string; text: string };
export type Trace = {
  item: WorkItem; matter: { id: string; name: string } | null; startedBy: string; startedAt: Date; steps: Step[];
  meta: string[]; draft: { id: string; content: DraftContent | null; inputsCount: number; status: string } | null;
  link: { href: string; label: string } | null;
};

const short = (name: string) => name.replace(/^In re Marriage of /, "").replace(/ custody.*| dissolution.*| · .*/i, "").split(/\s+v\.?\s+/)[0];
const initialName = (full: string) => { const [f, l] = full.split(" "); return l ? `${f} ${l[0]}.` : f; };
const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export function caseManager(now = new Date()) {
  const { start, end } = todayRange(now);
  const fv = firmView(now);
  const users = db.select().from(schema.user).all();
  const name = new Map(users.map((u) => [u.id, initialName(u.name)]));
  const admin = users.find((u) => u.role === "admin");
  const matters = db.select({ id: schema.matter.id, name: schema.matter.name, number: schema.matter.number, attorneyId: schema.matter.attorneyId }).from(schema.matter).all();
  const matterOf = new Map(matters.map((m) => [m.id, m]));

  const drafts = db.select().from(schema.aiDraft).all();
  const conflicts = db.select().from(schema.conflictCheck).where(and(eq(schema.conflictCheck.decision, "potential"), isNull(schema.conflictCheck.approvedAt))).all();
  const invoices = db.select().from(schema.invoice).where(eq(schema.invoice.status, "draft")).all();
  const runsToday = db.select().from(schema.aiRun).where(and(gte(schema.aiRun.createdAt, start), lt(schema.aiRun.createdAt, end))).all();

  const items: WorkItem[] = [
    ...drafts.filter((d) => d.status === "needs_review" || d.status === "drafting").map((d): WorkItem => {
      const m = matterOf.get(d.matterId);
      return { key: `draft:${d.id}`, title: `${m ? short(m.name) : "Matter"} ${d.title.replace(/^Draft /, "")}`, agent: "Drafting",
        state: d.status === "drafting" ? "running" : "review", waitingOn: d.status === "drafting" ? null : m ? name.get(m.attorneyId) ?? "an attorney" : "an attorney", since: d.updatedAt };
    }),
    ...conflicts.map((c): WorkItem => ({
      key: `conflict:${c.id}`, title: `Possible conflict: ${(JSON.parse(c.hits) as { name: string }[])[0]?.name ?? (JSON.parse(c.names) as string[])[0] ?? "match"}`,
      agent: "Conflict check", state: "review", waitingOn: "an attorney", since: c.createdAt,
    })),
    ...invoices.map((i): WorkItem => {
      const m = matterOf.get(i.matterId);
      return { key: `invoice:${i.id}`, title: `${m ? short(m.name) : "Matter"} invoice · ${formatMoney(i.totalCents)}`, agent: "Billing", state: "review", waitingOn: admin ? initialName(admin.name) : "an admin", since: i.createdAt };
    }),
    // Done today: AI runs that aren't waiting on anyone.
    ...runsToday.filter((r) => !r.draftId || !drafts.some((d) => d.id === r.draftId && (d.status === "needs_review" || d.status === "drafting"))).map((r): WorkItem => {
      const m = r.matterId ? matterOf.get(r.matterId) : null;
      const agent: WorkItem["agent"] = r.kind === "demand_outline" || r.kind === "client_update" ? "Drafting" : r.kind.endsWith("_readout") ? "Intake" : "Case Manager";
      return { key: `run:${r.id}`, title: `${r.action}${m ? ` · ${short(m.name)}` : ""}`, agent, state: "done", waitingOn: null, since: r.createdAt };
    }),
  ];
  const review = items.filter((i) => i.state === "review").sort((a, b) => a.since.getTime() - b.since.getTime());
  const running = items.filter((i) => i.state === "running");
  const done = items.filter((i) => i.state === "done").sort((a, b) => b.since.getTime() - a.since.getTime());

  // Runs per hour today (7 AM–8 PM), from AI runs, conflict checks and invoices created today.
  const stamps = [
    ...runsToday.map((r) => r.createdAt),
    ...db.select({ at: schema.conflictCheck.createdAt }).from(schema.conflictCheck).where(and(gte(schema.conflictCheck.createdAt, start), lt(schema.conflictCheck.createdAt, end))).all().map((x) => x.at),
    ...db.select({ at: schema.invoice.createdAt }).from(schema.invoice).where(and(gte(schema.invoice.createdAt, start), lt(schema.invoice.createdAt, end))).all().map((x) => x.at),
  ];
  const hours = Array.from({ length: 14 }, (_, i) => ({ hour: 7 + i, n: stamps.filter((d) => d.getHours() === 7 + i).length }));

  return { fv, review, running, done, hours, admin: admin ? initialName(admin.name) : null };
}

export function traceFor(key: string, items: WorkItem[]): Trace | null {
  const item = items.find((i) => i.key === key);
  if (!item) return null;
  const [type, id] = key.split(":");
  const users = new Map(db.select().from(schema.user).all().map((u) => [u.id, initialName(u.name)]));

  if (type === "draft" || (type === "run" && item.agent === "Drafting")) {
    const run = type === "run" ? db.select().from(schema.aiRun).where(eq(schema.aiRun.id, id)).get() : db.select().from(schema.aiRun).where(eq(schema.aiRun.draftId, id)).get();
    const draftId = type === "draft" ? id : run?.draftId;
    const d = draftId ? db.select().from(schema.aiDraft).where(eq(schema.aiDraft.id, draftId)).get() : null;
    if (!d) return null;
    const m = db.select().from(schema.matter).where(eq(schema.matter.id, d.matterId)).get() ?? null;
    const inputs = JSON.parse(d.inputs || "[]") as string[];
    const content = d.content ? (JSON.parse(d.content) as DraftContent) : null;
    // Why it started: a stage move (automation run at about the same time) or a person asking from Home.
    const auto = db.select().from(schema.automationRun).where(eq(schema.automationRun.matterId, d.matterId)).all()
      .filter((a) => Math.abs(a.createdAt.getTime() - d.createdAt.getTime()) < 5 * 60_000)[0];
    const startedBy = run?.userId ? `${users.get(run.userId)} from Home` : auto ? `Case Manager when the matter moved to ${auto.stage}` : "Case Manager";
    const reviewer = m ? users.get(m.attorneyId) ?? "the attorney" : "the attorney";
    // When drafting finished = when its AI run was logged (the draft row is updated again later, e.g. on review).
    // Runs backfilled from drafts made before the AI log existed have no real finish time.
    const elapsed = run && !run.id.startsWith("backfill-") ? run.createdAt.getTime() - d.createdAt.getTime() : null;
    const steps: Step[] = [
      { at: "0:00", agent: "Case Manager", text: auto ? `Saw the stage change (${auto.trigger}) and picked the ${d.kind === "demand_outline" ? "demand-outline" : "drafting"} workflow` : run?.userId ? `${users.get(run.userId)} asked for this from Home` : "Started the drafting workflow" },
      { at: null, agent: "Case Manager", text: "Handed off to Drafting" },
      { at: null, agent: "Drafting", text: inputs.length ? `${inputs.slice(0, 3).join(" · ")}${inputs.length > 3 ? ` · +${inputs.length - 3} more` : ""}` : "Read the matter facts" },
      ...(d.status === "drafting" ? [{ at: null, agent: "Drafting", text: "Writing the draft…" }]
        : d.status === "failed" ? [{ at: elapsed === null ? null : clock(elapsed), agent: "Drafting", text: `Stopped: ${d.error ?? "the step failed"}` }]
        : [{ at: elapsed === null ? null : clock(elapsed), agent: "Drafting", text: `Wrote ${content?.sections.length ?? 0} sections and ${content?.checks.length ?? 0} things to check, and sent it to ${reviewer} for review` }]),
      ...(d.reviewedAt && d.reviewedById ? [{ at: clock(d.reviewedAt.getTime() - d.createdAt.getTime()), agent: "Person", text: `${d.status === "approved" ? "Approved" : "Sent back"} by ${users.get(d.reviewedById)}` }] : []),
    ];
    const meta = [`${steps.length} steps`, ...(elapsed !== null && d.status !== "drafting" ? [`${Math.max(1, Math.round(elapsed / 1000))} sec`] : []), ...(run ? [`$${(run.costMicros / 1e6).toFixed(2)}`, run.model] : []), "2 agents"];
    return { item, matter: m ? { id: m.id, name: m.name } : null, startedBy, startedAt: d.createdAt, steps, meta,
      draft: { id: d.id, content, inputsCount: inputs.length, status: d.status }, link: m ? { href: `/matters/${m.id}`, label: "Open matter" } : null };
  }
  if (type === "conflict") {
    const c = db.select().from(schema.conflictCheck).where(eq(schema.conflictCheck.id, id)).get();
    if (!c) return null;
    const names = JSON.parse(c.names) as string[];
    const hits = JSON.parse(c.hits) as { name: string; role?: string; record?: string }[];
    return { item, matter: null, startedBy: users.get(c.runById) ?? "Staff", startedAt: c.createdAt,
      steps: [
        { at: "0:00", agent: "Conflict check", text: `Searched ${names.length} ${names.length === 1 ? "name" : "names"}: ${names.join(", ")}` },
        { at: null, agent: "Conflict check", text: `Found ${c.hitCount} possible ${c.hitCount === 1 ? "match" : "matches"}: ${hits.slice(0, 3).map((h) => `${h.name}${h.role ? ` (${h.role})` : ""}`).join(", ")}` },
        { at: null, agent: "Conflict check", text: "Marked “Potential conflict” — needs an attorney or admin to approve before the matter can open" },
      ],
      meta: [`run by ${users.get(c.runById) ?? "staff"}`, `${c.hitCount} hits`], draft: null, link: { href: "/conflicts", label: "Open conflict checks" } };
  }
  if (type === "invoice") {
    const inv = db.select().from(schema.invoice).where(eq(schema.invoice.id, id)).get();
    if (!inv) return null;
    const lines = db.select().from(schema.invoiceLine).where(eq(schema.invoiceLine.invoiceId, id)).all();
    const m = db.select().from(schema.matter).where(eq(schema.matter.id, inv.matterId)).get() ?? null;
    return { item, matter: m ? { id: m.id, name: m.name } : null, startedBy: users.get(inv.createdById) ?? "Staff", startedAt: inv.createdAt,
      steps: [
        { at: "0:00", agent: "Billing", text: `Collected ${lines.length} unbilled time ${lines.length === 1 ? "entry" : "entries"} (${(lines.reduce((n, l) => n + l.tenths, 0) / 10).toFixed(1)} h)` },
        { at: null, agent: "Billing", text: `Prepared draft ${inv.number} for ${formatMoney(inv.totalCents)} — nothing is sent until a person clicks Send` },
      ],
      meta: [inv.number, formatMoney(inv.totalCents)], draft: null, link: { href: `/invoices/${inv.id}`, label: "Open invoice" } };
  }
  // Other AI runs (questions, search, suggestions, readouts).
  const r = db.select().from(schema.aiRun).where(eq(schema.aiRun.id, id)).get();
  if (!r) return null;
  return { item, matter: null, startedBy: r.userId ? users.get(r.userId) ?? "Staff" : "Automation", startedAt: r.createdAt,
    steps: [{ at: "0:00", agent: item.agent, text: `${r.action} · ${r.outcome ?? "done"} · ${r.inputTokens.toLocaleString("en-US")} tokens in, ${r.outputTokens.toLocaleString("en-US")} out` }],
    meta: [`$${(r.costMicros / 1e6).toFixed(3)}`, r.model], draft: null, link: null };
}
