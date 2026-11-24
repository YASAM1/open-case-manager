// F041: one due-date treatment for tasks. Overdue → red date + "Overdue" pill (board pill style);
// due today or within 3 days → amber "Due soon" pill.
export function dueState(dueDate: string | null, today: string): "overdue" | "soon" | null {
  if (!dueDate) return null;
  if (dueDate < today) return "overdue";
  const days = (Date.parse(dueDate) - Date.parse(today)) / 86_400_000;
  return days <= 3 ? "soon" : null;
}

const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function TaskDue({ dueDate, today, width = "w-[200px]" }: { dueDate: string | null; today: string; width?: string }) {
  const state = dueState(dueDate, today);
  return (
    <span className={`flex ${width} shrink-0 items-center justify-end gap-2 whitespace-nowrap`} data-due={dueDate ?? ""} data-due-state={state ?? ""}>
      {state === "overdue" && <span className="rounded-full bg-danger-soft px-[7px] py-px text-[11px] font-semibold leading-[14px] text-danger">Overdue</span>}
      {state === "soon" && <span className="rounded-full bg-note px-[7px] py-px text-[11px] font-semibold leading-[14px] text-warn">Due soon</span>}
      <span className={`font-mono text-[12px] ${state === "overdue" ? "font-semibold text-danger" : "text-body"}`}>{dueDate ? fmt(dueDate) : "No date"}</span>
    </span>
  );
}
