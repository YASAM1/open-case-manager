import Link from "next/link";
import { Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";
import { getCalendarItems } from "@/lib/calendar";
import { todayIso } from "@/lib/format";

export const dynamic = "force-dynamic";

const pad = (n: number) => String(n).padStart(2, "0");
const ym = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const navBtn = "inline-flex h-7 items-center rounded-[7px] border border-line px-[10px] text-[12px] leading-4 text-body hover:bg-ground";

// Calendar (F044): month grid of open task due dates and key dates; each item opens its matter.
export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireUser();
  const today = todayIso();
  const requested = String((await searchParams).month ?? "");
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(requested) ? requested : today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const label = first.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const items = getCalendarItems(month);

  const cells: (string | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);

  return (
    <Panel
      title="Calendar"
      actions={
        <div className="flex items-center gap-2">
          <Link href={`/calendar?month=${ym(new Date(y, m - 2, 1))}`} className={navBtn} aria-label="Previous month">‹</Link>
          <span className="min-w-[110px] text-center text-[12px] font-medium leading-4 text-ink" aria-live="polite">{label}</span>
          <Link href={`/calendar?month=${ym(new Date(y, m, 1))}`} className={navBtn} aria-label="Next month">›</Link>
          <Link href="/calendar" className={navBtn}>Today</Link>
        </div>
      }
    >
      <div className="flex flex-col gap-4 px-14 pb-12 pt-10">
        <div className="flex items-end gap-3">
          <div className="flex grow flex-col gap-[6px]">
            <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">{label}</h1>
            <p className="text-[14px] leading-[18px] text-muted">{items.filter((i) => i.kind === "task").length} task due dates · {items.filter((i) => i.kind === "keyDate").length} key dates</p>
          </div>
          <div className="flex items-center gap-4 text-[12px] text-muted">
            <span className="flex items-center gap-[6px]"><span className="h-[10px] w-[14px] rounded-[3px] bg-primary-soft ring-1 ring-primary/30" />Key date</span>
            <span className="flex items-center gap-[6px]"><span className="size-[6px] rounded-full bg-ink" />Task due</span>
          </div>
        </div>

        <div role="grid" aria-label={label} className="grid grid-cols-7 overflow-clip rounded-[12px] border border-line">
          {WEEKDAYS.map((d) => (
            <div key={d} role="columnheader" className="border-b border-line bg-card-soft px-3 py-2 text-[12px] leading-4 text-faint">{d}</div>
          ))}
          {cells.map((date, i) => {
            const dayItems = date ? items.filter((it) => it.date === date) : [];
            const isToday = date === today;
            return (
              <div key={i} role="gridcell" data-date={date ?? ""} className={`flex min-h-[112px] flex-col gap-1 p-2 ${i % 7 ? "border-l border-line-soft" : ""} ${i >= 7 ? "border-t border-line-soft" : ""} ${date ? "" : "bg-card-soft/60"}`}>
                {date && (
                  <span className={`self-start font-mono text-[12px] leading-5 ${isToday ? "rounded-full bg-ink px-[7px] font-semibold text-white" : "px-1 text-muted"}`}>
                    {Number(date.slice(8))}
                  </span>
                )}
                {dayItems.map((it) => {
                  const overdue = it.kind === "task" && it.date < today;
                  return (
                    <Link
                      key={`${it.kind}-${it.id}`}
                      href={`/matters/${it.matterId}`}
                      title={`${it.matterNumber} · ${it.matterName}${it.ownerName ? ` · ${it.ownerName}` : ""}`}
                      data-cal-item={it.kind}
                      className={it.kind === "keyDate"
                        ? "truncate rounded-[5px] bg-primary-soft px-[6px] py-[2px] text-[12px] font-medium leading-4 text-primary hover:underline"
                        : `flex items-center gap-[6px] truncate px-1 text-[12px] leading-4 hover:underline ${overdue ? "text-danger" : "text-body"}`}
                    >
                      {it.kind === "task" && <span className={`size-[6px] shrink-0 rounded-full ${overdue ? "bg-danger" : "bg-ink"}`} aria-hidden />}
                      <span className="truncate">{it.label} <span className={`font-mono text-[10px] ${it.kind === "keyDate" ? "text-primary/70" : "text-faint"}`}>{it.matterNumber}</span></span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}
