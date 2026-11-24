import Link from "next/link";
import { Content, PageHeader, Panel } from "@/components/Panel";
import TaskCheckbox from "@/components/TaskCheckbox";
import TaskDue, { dueState } from "@/components/TaskDue";
import { requireUser } from "@/lib/current-user";
import { todayIso } from "@/lib/format";
import { listMyOpenTasks } from "@/lib/tasks";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";

// My Tasks (F042): the signed-in person's open tasks across all matters, by due date.
export default async function MyTasksPage() {
  const me = await requireUser();
  const today = todayIso();
  const tasks = listMyOpenTasks(me.id);
  const overdue = tasks.filter((t) => dueState(t.dueDate, today) === "overdue").length;

  return (
    <Panel title="My tasks">
      <Content>
        <PageHeader title="My tasks" subtitle={`${tasks.length} open · ${overdue} overdue · assigned to ${me.fullName}`} />
        {tasks.length === 0 ? (
          <p className="text-[13px] text-faint">Nothing assigned to you right now.</p>
        ) : (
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
        )}
      </Content>
    </Panel>
  );
}
