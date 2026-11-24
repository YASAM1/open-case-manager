import Link from "next/link";
import DraftActions from "@/components/DraftActions";
import { Panel } from "@/components/Panel";
import { caseManager, traceFor, type WorkItem } from "@/lib/agent-runs";
import { requireUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";

const age = (since: Date, now: Date) => {
  const m = Math.max(0, Math.floor((now.getTime() - since.getTime()) / 60_000));
  return m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 1440)}d`;
};
const DOT = { review: "bg-[#D9A54A]", running: "bg-[#5DBB95]", done: "bg-primary" } as const;

// Agents and People · Case Manager drill-in (F114), Paper "Agents and People · Drill-in (Case Manager)".
export default async function CaseManagerPage({ searchParams }: { searchParams: Promise<{ filter?: string; run?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const now = new Date();
  const cm = caseManager(now);
  const filter = sp.filter === "running" ? "running" : sp.filter === "done" ? "done" : "review";
  const list: WorkItem[] = filter === "running" ? cm.running : filter === "done" ? cm.done : cm.review;
  const all = [...cm.review, ...cm.running, ...cm.done];
  const selectedKey = sp.run && all.some((i) => i.key === sp.run) ? sp.run : list[0]?.key ?? null;
  const trace = selectedKey ? traceFor(selectedKey, all) : null;
  const href = (f: string, run?: string | null) => `/agents-people/case-manager?filter=${f}${run ? `&run=${encodeURIComponent(run)}` : ""}`;
  const maxHour = Math.max(1, ...cm.hours.map((h) => h.n));
  const nowHour = now.getHours();
  const team = [{ name: "All agents", runs: cm.fv.caseManager.runs, toReview: cm.fv.caseManager.toReview, status: cm.fv.caseManager.status, lead: true },
    ...cm.fv.sub.map((a) => ({ name: a.name, runs: a.runs, toReview: a.toReview, status: a.status, lead: false }))];
  const statusDot = { running: "bg-[#5DBB95]", working: "bg-primary", waiting: "bg-[#D9A54A]", away: "bg-[#B9B7B0]" } as const;

  return (
    <Panel title="Agents and People">
      <div className="flex flex-col gap-8 px-14 pb-12 pt-10">
        <div className="flex items-end gap-3">
          <div className="flex grow flex-col gap-[6px]">
            <nav aria-label="Breadcrumb" className="flex items-center gap-[6px] pb-1 text-[13px] leading-4 text-muted">
              <Link href="/agents-people" className="hover:text-ink">Agents and People</Link><span className="text-[#B9B7B0]">/</span>
              <Link href="/agents-people" className="hover:text-ink">Firm view</Link><span className="text-[#B9B7B0]">/</span>
              <span aria-current="page" className="font-medium text-ink">Case Manager</span>
            </nav>
            <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">Case Manager</h1>
            <p className="text-[14px] leading-[18px] text-muted">Lead agent{cm.admin ? ` · reports to ${cm.admin}` : ""} · runs Intake, Conflict check, Drafting and Billing · everything it writes stays a draft until a person approves it</p>
          </div>
          <Link href={href("review")} className="flex h-9 shrink-0 items-center gap-2 rounded-[9px] bg-ink px-[14px] text-[13px] font-medium text-panel">
            <span className="size-[7px] rounded-full bg-[#D9A54A]" aria-hidden />Needs review <span className="font-mono text-[12px] font-semibold text-[#D9A54A]">{cm.review.length}</span>
          </Link>
        </div>

        <section aria-label="Agents" className="flex gap-[10px]">
          {team.map((t) => (
            <div key={t.name} data-team={t.name} className={`flex shrink grow basis-0 flex-col gap-[6px] rounded-[10px] bg-panel px-4 py-[14px] ${t.lead ? "border-2 border-ink" : "border border-line"}`}>
              <span className="flex justify-between"><span className={`text-[13px] leading-4 ${t.lead ? "font-semibold text-ink" : "font-medium text-body"}`}>{t.name}</span><span className={`size-[7px] rounded-full ${statusDot[t.status]}`} aria-label={t.status} /></span>
              <span className="flex items-baseline gap-2">
                <span className="font-mono text-[26px] font-medium leading-8 tracking-[-0.04em] text-ink">{t.runs}</span>
                <span className="text-[12px] leading-4 text-muted">runs · <span className={t.toReview ? "font-semibold text-warn" : ""}>{t.toReview} to review</span></span>
              </span>
            </div>
          ))}
        </section>

        <div className="flex border-t border-line pt-6">
          <section aria-label="Today's runs" className="flex w-[440px] shrink-0 flex-col gap-[14px] border-r border-line pr-7">
            <div className="flex flex-col gap-[10px]">
              <div className="flex items-baseline justify-between">
                <h2 className="text-[15px] font-semibold leading-[18px] text-ink">Today&apos;s runs</h2>
                <span className="text-[12px] leading-4 text-faint">{cm.fv.caseManager.runs} runs · now {now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
              </div>
              <svg viewBox="0 0 412 68" className="h-auto w-full" role="img" aria-label="Runs per hour today">
                {cm.hours.map((h, i) => {
                  const past = h.hour <= nowHour;
                  const ht = h.n ? Math.max(4, (h.n / maxHour) * 44) : 2;
                  return (
                    <g key={h.hour}>
                      <rect x={i * 30} y={48 - ht} width="22" height={ht} rx={h.n ? 2 : 1} fill={!h.n ? "var(--color-line-soft)" : h.hour === nowHour ? "#5DBB95" : past ? "var(--color-ink)" : "var(--color-line-soft)"}><title>{`${h.hour % 12 || 12}${h.hour < 12 ? "a" : "p"}: ${h.n} runs`}</title></rect>
                      {(h.hour === 7 || h.hour === 10 || h.hour === 16 || h.hour === 20 || h.hour === nowHour) && (
                        <text x={i * 30 + 11} y="64" textAnchor="middle" fontSize="10" fontFamily="var(--font-mono)" fontWeight={h.hour === nowHour ? 600 : 400} fill={h.hour === nowHour ? "var(--color-primary)" : "var(--color-faint)"}>
                          {h.hour === nowHour ? "now" : `${h.hour % 12 || 12}${h.hour < 12 ? "a" : "p"}`}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
              <div className="flex gap-[6px]" role="tablist" aria-label="Filter runs">
                {([["review", `Needs review · ${cm.review.length}`], ["running", `Running · ${cm.running.length}`], ["done", `Done · ${cm.done.length}`]] as const).map(([f, label]) => (
                  <Link key={f} role="tab" aria-selected={filter === f} href={href(f)} className={`flex h-[26px] items-center rounded-[6px] px-[10px] text-[12px] leading-4 ${filter === f ? "bg-ground font-medium text-ink" : "text-muted hover:text-ink"}`}>{label}</Link>
                ))}
              </div>
            </div>
            <ul className="flex flex-col">
              {list.length === 0 && <li className="p-[10px] text-[13px] text-faint">{filter === "review" ? "Nothing is waiting for review." : filter === "running" ? "Nothing is running right now." : "No finished runs yet today."}</li>}
              {list.slice(0, 12).map((i) => {
                const on = i.key === selectedKey;
                return (
                  <li key={i.key}>
                    <Link href={href(filter, i.key)} data-run={i.key} aria-current={on ? "true" : undefined} className={`flex items-center gap-3 p-[10px] ${on ? "rounded-[8px] bg-ground" : "border-b border-line-soft hover:bg-card-soft"}`}>
                      <span className={`size-2 shrink-0 rounded-full ${DOT[i.state]}`} aria-hidden />
                      <span className="flex min-w-0 shrink grow basis-0 flex-col gap-[2px]">
                        <span className={`truncate text-[13px] leading-4 text-ink ${on ? "font-semibold" : "font-medium"}`}>{i.title}</span>
                        <span className="truncate text-[12px] leading-4 text-muted">{i.agent}{i.waitingOn ? ` · waiting on ${i.waitingOn}` : i.state === "running" ? " · running" : ""}</span>
                      </span>
                      <span className={`whitespace-nowrap font-mono text-[11px] leading-[14px] ${i.state === "review" && on ? "text-warn" : "text-faint"}`}>{age(i.since, now)}</span>
                    </Link>
                  </li>
                );
              })}
              {list.length > 12 && <li className="p-[10px] text-center text-[12px] text-muted">+ {list.length - 12} more</li>}
            </ul>
          </section>

          <section aria-label="Run trace" className="flex shrink grow basis-0 flex-col gap-[18px] pl-7">
            {!trace ? <p className="text-[13px] text-faint">Pick a run to see each step.</p> : (
              <>
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-[10px]">
                    <h2 className="text-[18px] font-semibold leading-[22px] tracking-[-0.01em] text-ink" data-trace-title>{trace.item.title}</h2>
                    {trace.item.waitingOn && <span className="flex h-[22px] items-center gap-[6px] rounded-full bg-note px-2 text-[12px] font-medium leading-4 text-[#8A5A12]"><span className="size-[6px] rounded-full bg-warn" />Waiting on {trace.item.waitingOn}</span>}
                    {trace.draft?.status === "approved" && <span className="flex h-[22px] items-center rounded-full bg-primary-soft px-2 text-[12px] font-medium text-primary">Approved</span>}
                  </div>
                  <p className="text-[13px] leading-4 text-muted">{trace.matter ? <><Link href={`/matters/${trace.matter.id}`} className="hover:underline">{trace.matter.name}</Link> · </> : null}started by {trace.startedBy} {trace.startedAt.toDateString() === now.toDateString() ? "at" : "on"} {trace.startedAt.toDateString() === now.toDateString() ? trace.startedAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : trace.startedAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
                  <p className="flex flex-wrap gap-4 font-mono text-[12px] leading-4 text-faint">{trace.meta.map((m) => <span key={m}>{m}</span>)}</p>
                </div>
                <ol className="flex flex-col rounded-[10px] border border-line px-[14px] py-[6px]" aria-label="Steps">
                  {trace.steps.map((s, i) => (
                    <li key={i} className="flex min-h-10 items-center gap-3 border-b border-line-soft py-2 last:border-0">
                      <span className="w-[44px] shrink-0 font-mono text-[11px] leading-[14px] text-faint">{s.at ?? "·"}</span>
                      <span className={`w-[110px] shrink-0 text-[11px] font-semibold uppercase leading-[14px] ${s.agent === "Case Manager" ? "text-primary" : "text-muted"}`}>{s.agent}</span>
                      <span className="shrink grow basis-0 text-[13px] leading-4 text-ink">{s.text}</span>
                    </li>
                  ))}
                </ol>
                {trace.draft?.content && (
                  <div className="flex flex-col gap-3 rounded-[10px] border border-line bg-card-soft p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-semibold uppercase leading-4 tracking-[0.04em] text-faint">Draft · {trace.item.title.split(" ").slice(1).join(" ")}</span>
                      <span className="text-[12px] leading-4 text-muted">{trace.draft.status === "needs_review" ? "Not saved to the matter until approved" : trace.draft.status === "approved" ? "Saved to the matter" : ""}</span>
                    </div>
                    <div className="flex flex-col gap-2 font-serif text-[15px] leading-[23px] text-ink">
                      {trace.draft.content.sections.slice(0, 4).map((s) => <p key={s.heading}><span className="font-semibold">{s.heading}.</span> {s.detail}</p>)}
                      {trace.draft.content.sections.length > 4 && <p className="font-sans text-[12px] text-muted">+ {trace.draft.content.sections.length - 4} more sections</p>}
                    </div>
                    {trace.draft.status === "needs_review" && <DraftActions draftId={trace.draft.id} content={trace.draft.content} inputsCount={trace.draft.inputsCount} labels={{ approve: "Approve & save", reject: "Send back" }} />}
                  </div>
                )}
                {trace.link && <Link href={trace.link.href} className="self-start text-[13px] font-medium text-ink underline">{trace.link.label}</Link>}
              </>
            )}
          </section>
        </div>
      </div>
    </Panel>
  );
}
