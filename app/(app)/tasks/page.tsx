import Link from "next/link";
import type { ReactNode } from "react";
import { Content, PageHeader, Panel } from "@/components/Panel";
import TaskCheckbox from "@/components/TaskCheckbox";
import TaskDue from "@/components/TaskDue";
import { requireUser } from "@/lib/current-user";
import { formatDateTime, todayIso } from "@/lib/format";
import { listMyOpenTasks, myDraftsToReview } from "@/lib/tasks";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";

function Group({ id, title, count, tone, children, empty }: { id: string; title: string; count: number; tone: "danger" | "warn" | "muted"; children: ReactNode; empty: string }) {
  const color = tone === "danger" ? "text-danger" : tone === "warn" ? "text-warn" : "text-muted";
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2" data-group={title}>
      <h2 id={id} className="flex items-baseline gap-2 text-[14px] font-semibold leading-[18px] text-ink">
        {title}<span className={`font-mono text-[12px] font-semibold ${count ? color : "text-faint"}`} data-count>{count}</span>
      </h2>
      {count === 0 ? <p className="border-t border-line pt-3 text-[13px] text-faint">{empty}</p> : children}
    </section>
  );
}

type T = ReturnType<typeof listMyOpenTasks>[number];
function TaskTable({ tasks, today }: { tasks: T[]; today: string }) {
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr>
          <th className={`${th} w-8`}><span className="sr-only">Done</span></th>
          <th className={th}>Task</th>
          <th className={`${th} w-[340px]`}>Matter</th>
          <th className={`${th} w-[200px] pr-0 text-right`}>Due</th>
        </tr>
      </thead>
      <tbody>
        {tasks.map((t) => (
          <tr key={t.id} data-my-task={t.title}>
            <td className={td}><TaskCheckbox taskId={t.id} title={t.title} done={false} /></td>
            <td className={td}>
              {t.title}
              {t.source === "automation" && <span className="ml-2 rounded-[5px] border border-line px-[6px] py-px align-middle text-[11px] leading-[14px] text-muted">Automation</span>}
            </td>
            <td className={td}>
              <Link href={`/matters/${t.matterId}`} className="hover:underline">{t.matterName}</Link>
              <div className="font-mono text-[11px] leading-[14px] text-muted">{t.matterNumber}</div>
            </td>
            <td className={`${td} pr-0`}><TaskDue dueDate={t.dueDate} today={today} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// My Tasks (F042/F045): overdue, due this week, AI drafts waiting for review, then everything later.
export default async function MyTasksPage() {
  const me = await requireUser();
  const today = todayIso();
  const weekEnd = todayIso(new Date(Date.now() + 6 * 86_400_000));
  const tasks = listMyOpenTasks(me.id);
  const overdue = tasks.filter((t) => t.dueDate !== null && t.dueDate < today);
  const thisWeek = tasks.filter((t) => t.dueDate !== null && t.dueDate >= today && t.dueDate <= weekEnd);
  const later = tasks.filter((t) => !overdue.includes(t) && !thisWeek.includes(t));
  const drafts = myDraftsToReview(me.id, me.role);

  return (
    <Panel title="My tasks">
      <Content>
        <PageHeader title="My tasks" subtitle={`${tasks.length} open · assigned to ${me.fullName}`} />
        <Group id="g-overdue" title="Overdue" count={overdue.length} tone="danger" empty="Nothing overdue.">
          <TaskTable tasks={overdue} today={today} />
        </Group>
        <Group id="g-week" title="Due this week" count={thisWeek.length} tone="warn" empty="Nothing due in the next 7 days.">
          <TaskTable tasks={thisWeek} today={today} />
        </Group>
        <Group id="g-review" title="Waiting for AI review" count={drafts.length} tone="warn" empty="No AI drafts waiting on you.">
          <ul className="border-t border-line">
            {drafts.map((d) => (
              <li key={d.id} data-review-item={d.title} className="flex h-12 items-center gap-4 border-b border-line-soft">
                <span className="shrink-0 rounded-full bg-note px-2 py-[2px] text-[11px] font-semibold leading-[14px] text-warn">Needs review</span>
                <Link href="/review" className="min-w-0 grow truncate text-[14px] leading-[18px] text-ink hover:underline">{d.title}</Link>
                <Link href={`/matters/${d.matterId}`} className="w-[340px] shrink-0 truncate text-[13px] text-body hover:underline">
                  {d.matterName} <span className="font-mono text-[11px] text-muted">{d.matterNumber}</span>
                </Link>
                <span className="w-[200px] shrink-0 text-right font-mono text-[12px] text-muted">{formatDateTime(d.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Group>
        {later.length > 0 && (
          <Group id="g-later" title="Later" count={later.length} tone="muted" empty="">
            <TaskTable tasks={later} today={today} />
          </Group>
        )}
      </Content>
    </Panel>
  );
}
