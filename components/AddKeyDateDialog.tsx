"use client";

import { useActionState, useEffect, useRef } from "react";
import type { KeyDateState } from "@/lib/actions/tasks";
import { dialogCls } from "./AddPersonDialog";
import { Field, Input, btnPrimary, btnSecondary } from "./ui";

type Action = (prev: KeyDateState, fd: FormData) => Promise<KeyDateState>;
const SUGGESTIONS = ["Hearing", "Mediation", "Deposition", "Trial", "Statute of limitations", "Discovery cutoff", "Response due"];

// F043: on-page dialog to add a key date.
export default function AddKeyDateDialog({ action }: { action: Action }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState<KeyDateState, FormData>(action, {});
  const e = state.errors ?? {};
  const v = state.values ?? {};
  useEffect(() => { if (state.ok) ref.current?.close(); }, [state.ok, state.attempt]);

  return (
    <>
      <button type="button" className={btnSecondary} onClick={() => ref.current?.showModal()}>+ Add key date</button>
      <dialog ref={ref} aria-labelledby="kd-title" className={dialogCls}>
        <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-4 p-[18px]">
          <h2 id="kd-title" className="text-[14px] font-semibold leading-[18px]">Add key date</h2>
          {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Label" htmlFor="kd-label" error={e.label}>
              <Input id="kd-label" name="label" list="kd-suggestions" defaultValue={v.label} error={e.label} autoComplete="off" />
            </Field>
            <Field label="Date" htmlFor="kd-date" error={e.date}>
              <Input id="kd-date" name="date" type="date" defaultValue={v.date} error={e.date} />
            </Field>
          </div>
          <datalist id="kd-suggestions">{SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Add key date"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
