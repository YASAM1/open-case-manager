import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";
import { personDay, type DayItem } from "@/lib/person-day";

export const dynamic = "force-dynamic";

// Agents and People · a person's day (F115). Extends the v2 shell (no Paper screen for this one).
// Admins and attorneys can open anyone; paralegals only their own page.
export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  if (me.role === "paralegal" && id !== me.id) forbidden();
  const d = personDay(id);
  if (!d) notFound();
  const now = new Date();

  const stats: [string, string, string][] = [
    ["Tasks done", String(d.tasks.length), `of ${d.dueToday} due today`],
    ["Hours logged", d.hours.toFixed(1), `${d.time.length} ${d.time.length === 1 ? "entry" : "entries"}`],
    ["Items sent", String(d.sent.length), "emails, invoices, documents, form links"],
    ["Approvals given", String(d.approvals.length), "AI drafts and conflict checks"],
  ];

  return (
    <Panel title="Agents and People">
      <div className="flex flex-col gap-8 px-14 pb-12 pt-10">
        <div className="flex items-end gap-3">
          <div className="flex grow flex-col gap-[6px]">
            <nav aria-label="Breadcrumb" className="flex items-center gap-[6px] pb-1 text-[13px] leading-4 text-muted">
              <Link href="/agents-people" className="hover:text-ink">Agents and People</Link><span className="text-[#B9B7B0]">/</span>
              <Link href="/agents-people" className="hover:text-ink">Firm view</Link><span className="text-[#B9B7B0]">/</span>
              <span aria-current="page" className="font-medium text-ink">{d.user.name}</span>
            </nav>
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-panel" style={{ backgroundColor: d.user.avatarColor }}>{d.user.initials}</span>
              <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">{d.user.name}</h1>
            </div>
            <p className="text-[14px] leading-[18px] text-muted">{d.user.title} · today, {now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
          </div>
        </div>

        <section aria-label="Today" className="flex border-y border-line">
          {stats.map(([label, value, note], i) => (
            <div key={label} className={`flex shrink grow basis-0 flex-col gap-[6px] py-4 ${i ? "border-l border-line px-5" : "pr-5"}`}>
              <span className="text-[13px] leading-4 text-muted">{label}</span>
              <span className="flex items-baseline gap-2">
                <span className="font-mono text-[24px] font-medium leading-9 tracking-[-0.04em] text-ink" data-person-stat={label}>{value}</span>
                <span className="text-[12px] leading-4 text-muted">{note}</span>
              </span>
            </div>
          ))}
        </section>

        <div className="grid grid-cols-2 gap-x-12 gap-y-8">
          <DayList title="Tasks done" items={d.tasks} empty="No tasks completed today." />
          <DayList title="Time logged" items={d.time} empty="No time logged today." />
          <DayList title="Sent" items={d.sent} empty="Nothing sent today." />
          <DayList title="Approvals given" items={d.approvals} empty="No approvals today." />
        </div>

        <p className="flex items-center gap-2 rounded-[10px] bg-card px-[14px] py-3 text-[13px] leading-4 text-muted" data-privacy-note>
          <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden className="shrink-0"><path d="M8 2.5l4.5 1.8v3.6c0 2.8-1.9 4.9-4.5 5.6-2.6-.7-4.5-2.8-4.5-5.6V4.3L8 2.5z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
          Built only from records the app already keeps: tasks, time entries, sends and approvals. There is no screen capture, keystroke logging or idle tracking.
        </p>
      </div>
    </Panel>
  );
}

function DayList({ title, items, empty }: { title: string; items: DayItem[]; empty: string }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col">
      <h2 className="border-b border-line pb-3 text-[15px] font-semibold leading-[18px] text-ink">{title} <span className="font-mono text-[12px] font-normal text-faint">{items.length}</span></h2>
      {items.length === 0 && <p className="py-3 text-[13px] text-faint">{empty}</p>}
      <ul className="flex flex-col">
        {items.map((it, i) => (
          <li key={i} className="flex min-h-10 items-center gap-3 border-b border-line-soft py-2 last:border-0">
            <span className="w-[56px] shrink-0 font-mono text-[11px] leading-[14px] text-faint">{it.at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
            <span className="flex min-w-0 shrink grow basis-0 flex-col gap-[2px]">
              <span className="truncate text-[13px] leading-4 text-ink">{it.text}</span>
              {it.matter && <Link href={`/matters/${it.matter.id}`} className="truncate text-[12px] leading-4 text-muted hover:underline">{it.matter.name}</Link>}
            </span>
            {it.detail && <span className="shrink-0 font-mono text-[12px] text-body">{it.detail}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
