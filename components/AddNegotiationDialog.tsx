"use client";

import { useActionState, useEffect, useRef } from "react";
import type { NegotiationState } from "@/lib/actions/negotiations";
import { dialogCls } from "./AddPersonDialog";
import { Field, Input, btnPrimary, btnSecondary, inputCls } from "./ui";

type Action = (prev: NegotiationState, fd: FormData) => Promise<NegotiationState>;

// F124: on-page dialog to record a demand or an offer.
export default function AddNegotiationDialog({ action }: { action: Action }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState<NegotiationState, FormData>(action, {});
  const e = state.errors ?? {};
  const v = state.values ?? {};
  useEffect(() => { if (state.ok) ref.current?.close(); }, [state.ok, state.attempt]);

  return (
    <>
      <button type="button" className={btnSecondary} onClick={() => ref.current?.showModal()}>+ Add entry</button>
      <dialog ref={ref} aria-labelledby="neg-title" className={dialogCls}>
        <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-4 p-[18px]">
          <h2 id="neg-title" className="text-[14px] font-semibold leading-[18px]">Add a demand or offer</h2>
          {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}
          <fieldset className="flex flex-col gap-[6px]">
            <legend className="pb-[6px] text-[12px] font-medium leading-4 text-body">Type</legend>
            <div className="flex gap-2" role="radiogroup">
              {([["demand", "Demand (we asked)"], ["offer", "Offer (they offered)"]] as const).map(([k, label]) => (
                <label key={k} className="flex h-9 grow cursor-pointer items-center gap-[10px] rounded-[8px] border border-input px-3 text-[14px] text-body has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:font-medium has-[:checked]:text-ink">
                  <input type="radio" name="kind" value={k} defaultChecked={(v.kind || "demand") === k} className="accent-primary" />
                  {label}
                </label>
              ))}
            </div>
            {e.kind && <p role="alert" className="text-[12px] text-danger">{e.kind}</p>}
          </fieldset>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Amount (USD)" htmlFor="neg-amount" error={e.amount}>
              <Input id="neg-amount" name="amount" inputMode="decimal" defaultValue={v.amount} error={e.amount} autoComplete="off" />
            </Field>
            <Field label="Date" htmlFor="neg-date" error={e.date}>
              <Input id="neg-date" name="date" type="date" defaultValue={v.date} error={e.date} />
            </Field>
          </div>
          <Field label="To / from" htmlFor="neg-party" error={e.party} hint="e.g. the insurer or adjuster">
            <Input id="neg-party" name="party" defaultValue={v.party} error={e.party} autoComplete="off" />
          </Field>
          <Field label="Note" htmlFor="neg-note" error={e.note}>
            <textarea id="neg-note" name="note" defaultValue={v.note} rows={2} className={`${inputCls} h-auto py-2`} />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Add entry"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
