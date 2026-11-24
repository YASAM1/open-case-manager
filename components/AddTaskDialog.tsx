"use client";

import { useActionState, useEffect, useRef } from "react";
import type { TaskFormState } from "@/lib/actions/tasks";
import { dialogCls } from "./AddPersonDialog";
import { Field, Input, Select, btnPrimary, btnSecondary } from "./ui";

type Action = (prev: TaskFormState, fd: FormData) => Promise<TaskFormState>;

// F039: on-page dialog to add a task (title, owner, due date).
export default function AddTaskDialog({ action, staff, defaultOwnerId }: { action: Action; staff: { id: string; name: string; role: string }[]; defaultOwnerId: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState<TaskFormState, FormData>(action, {});
  const e = state.errors ?? {};
  const v = state.values ?? {};
  useEffect(() => { if (state.ok) ref.current?.close(); }, [state.ok, state.attempt]);

  return (
    <>
      <button type="button" className={btnSecondary} onClick={() => ref.current?.showModal()}>+ Add task</button>
      <dialog ref={ref} aria-labelledby="task-title" className={dialogCls}>
        <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-4 p-[18px]">
          <h2 id="task-title" className="text-[14px] font-semibold leading-[18px]">Add task</h2>
          {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}
          <Field label="Title" htmlFor="task-name" error={e.title}>
            <Input id="task-name" name="title" defaultValue={v.title} error={e.title} autoComplete="off" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Owner" htmlFor="task-owner" error={e.ownerId}>
              <Select id="task-owner" name="ownerId" defaultValue={v.ownerId ?? defaultOwnerId} error={e.ownerId}>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.role[0].toUpperCase() + s.role.slice(1)}</option>)}
              </Select>
            </Field>
            <Field label="Due date" htmlFor="task-due" error={e.dueDate} hint="Optional">
              <Input id="task-due" name="dueDate" type="date" defaultValue={v.dueDate} error={e.dueDate} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Add task"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
