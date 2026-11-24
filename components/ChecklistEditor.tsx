"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import type { ChecklistItem, KeyDateItem } from "@/lib/checklists";
import { btnPrimary, btnSecondary, inputCls } from "./ui";

export type ChecklistState = { ok?: boolean; error?: string; attempt?: number };
type Action = (prev: ChecklistState, fd: FormData) => Promise<ChecklistState>;

const small = `${inputCls.replace("w-full", "")} h-8 bg-panel text-[13px]`;
const iconBtn = "flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-line bg-panel text-[13px] text-body hover:bg-ground disabled:opacity-40";

// F073/F074: edit a list of tasks (title, due in N days, owner) and, for matter templates, key dates.
export default function ChecklistEditor({ action, tasks: initialTasks, keyDates: initialKeyDates, cancelHref, taskHint, readOnly, savedMessage = "Saved." }: {
  savedMessage?: string;
  action: Action;
  tasks: ChecklistItem[];
  keyDates?: KeyDateItem[]; // matter templates only
  cancelHref: string;
  taskHint: string;
  readOnly?: boolean;
}) {
  const [state, formAction, pending] = useActionState<ChecklistState, FormData>(action, {});
  const [tasks, setTasks] = useState(initialTasks);
  const [dates, setDates] = useState(initialKeyDates ?? []);
  const setTask = (i: number, patch: Partial<ChecklistItem>) => setTasks((ts) => ts.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const move = (i: number, d: -1 | 1) => setTasks((ts) => { const n = [...ts]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  const setDate = (i: number, patch: Partial<KeyDateItem>) => setDates((ds) => ds.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    // Submitted by hand (not <form action>) so React doesn't reset the controlled rows after saving.
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => formAction(fd)); }} className="flex max-w-[860px] flex-col gap-6">
      <input type="hidden" name="tasks" value={JSON.stringify(tasks)} />
      {initialKeyDates && <input type="hidden" name="keyDates" value={JSON.stringify(dates)} />}
      {state.error && <p role="alert" className="rounded-[8px] bg-danger-soft px-3 py-2 text-[13px] text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="rounded-[8px] bg-primary-soft px-3 py-2 text-[13px] text-primary">{savedMessage}</p>}

      <fieldset className="flex flex-col gap-2" disabled={readOnly}>
        <legend className="pb-2 text-[13px] font-semibold text-ink">Tasks</legend>
        <p className="pb-1 text-[12px] leading-4 text-muted">{taskHint}</p>
        {tasks.length === 0 && <p className="text-[13px] text-faint">No tasks.</p>}
        {tasks.map((t, i) => (
          <div key={i} className="flex items-center gap-2" data-checklist-row={i}>
            <span className="w-6 shrink-0 font-mono text-[12px] text-muted">{String(i + 1).padStart(2, "0")}</span>
            <input aria-label={`Task ${i + 1} title`} value={t.title} onChange={(e) => setTask(i, { title: e.target.value })} placeholder="Task title" className={`${small} min-w-0 grow`} />
            <label className="flex shrink-0 items-center gap-[6px] whitespace-nowrap text-[12px] text-muted">
              Due in
              <input aria-label={`Task ${i + 1} due in days`} type="number" min={0} max={365} value={t.dueInDays} onChange={(e) => setTask(i, { dueInDays: Number(e.target.value) })} className={`${small} w-[64px] text-right font-mono`} />
              days
            </label>
            <select aria-label={`Task ${i + 1} owner`} value={t.owner} onChange={(e) => setTask(i, { owner: e.target.value as ChecklistItem["owner"] })} className={`${small} w-[120px] shrink-0`}>
              <option value="attorney">Attorney</option>
              <option value="paralegal">Paralegal</option>
            </select>
            <button type="button" className={iconBtn} aria-label={`Move task ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button type="button" className={iconBtn} aria-label={`Move task ${i + 1} down`} disabled={i === tasks.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button type="button" className={iconBtn} aria-label={`Remove task ${i + 1}`} onClick={() => setTasks((ts) => ts.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        {!readOnly && <button type="button" className={`${btnSecondary} self-start`} onClick={() => setTasks((ts) => [...ts, { title: "", dueInDays: 7, owner: "paralegal" }])}>+ Add task</button>}
      </fieldset>

      {initialKeyDates && (
        <fieldset className="flex flex-col gap-2" disabled={readOnly}>
          <legend className="pb-2 text-[13px] font-semibold text-ink">Key dates</legend>
          <p className="pb-1 text-[12px] leading-4 text-muted">Added to the matter&apos;s Key dates, counted from the day it opens.</p>
          {dates.length === 0 && <p className="text-[13px] text-faint">No key dates.</p>}
          {dates.map((k, i) => (
            <div key={i} className="flex items-center gap-2" data-keydate-row={i}>
              <span className="w-6 shrink-0 font-mono text-[12px] text-muted">{String(i + 1).padStart(2, "0")}</span>
              <input aria-label={`Key date ${i + 1} label`} value={k.label} onChange={(e) => setDate(i, { label: e.target.value })} placeholder="Key date label" className={`${small} min-w-0 grow`} />
              <label className="flex shrink-0 items-center gap-[6px] whitespace-nowrap text-[12px] text-muted">
                <input aria-label={`Key date ${i + 1} days after opening`} type="number" min={0} max={3650} value={k.daysAfterOpening} onChange={(e) => setDate(i, { daysAfterOpening: Number(e.target.value) })} className={`${small} w-[72px] text-right font-mono`} />
                days after opening
              </label>
              <button type="button" className={iconBtn} aria-label={`Remove key date ${i + 1}`} onClick={() => setDates((ds) => ds.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          {!readOnly && <button type="button" className={`${btnSecondary} self-start`} onClick={() => setDates((ds) => [...ds, { label: "", daysAfterOpening: 30 }])}>+ Add key date</button>}
        </fieldset>
      )}

      <div className="flex items-center gap-2 border-t border-line pt-4">
        {!readOnly && <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Save"}</button>}
        <Link href={cancelHref} className={btnSecondary}>{readOnly ? "Back" : "Cancel"}</Link>
      </div>
    </form>
  );
}
