"use client";

import { useActionState, useEffect, useRef } from "react";
import type { ManualTimeState } from "@/lib/actions/time";
import { dialogCls } from "./AddPersonDialog";
import { Field, Input, btnPrimary, btnSecondary } from "./ui";

type Action = (prev: ManualTimeState, fd: FormData) => Promise<ManualTimeState>;

// F057: add time by hand.
export default function AddTimeDialog({ action }: { action: Action }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState<ManualTimeState, FormData>(action, {});
  const e = state.errors ?? {};
  const v = state.ok ? {} : state.values ?? {};
  const today = new Date().toLocaleDateString("en-CA");
  useEffect(() => { if (state.ok) ref.current?.close(); }, [state.ok, state.attempt]);

  return (
    <>
      <button type="button" className={btnSecondary} onClick={() => ref.current?.showModal()}>+ Add time</button>
      <dialog ref={ref} aria-labelledby="time-title" className={dialogCls}>
        <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-4 p-[18px]">
          <h2 id="time-title" className="text-[14px] font-semibold leading-[18px]">Add time</h2>
          {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Date" htmlFor="time-date" error={e.date}>
              <Input id="time-date" name="date" type="date" max={today} defaultValue={v.date ?? today} error={e.date} />
            </Field>
            <Field label="Hours" htmlFor="time-hours" error={e.hours} hint="In tenths, like 1.5">
              <Input id="time-hours" name="hours" inputMode="decimal" defaultValue={v.hours} error={e.hours} autoComplete="off" />
            </Field>
          </div>
          <Field label="Description" htmlFor="time-desc" error={e.description}>
            <Input id="time-desc" name="description" defaultValue={v.description} error={e.description} autoComplete="off" />
          </Field>
          <label className="flex items-center gap-2 text-[13px] text-body">
            <input type="checkbox" name="billable" defaultChecked={v.billable === undefined ? true : v.billable === "on"} className="accent-primary" />
            Billable
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Add time"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
