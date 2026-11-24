"use client";

import { useActionState } from "react";
import type { CheckFormState } from "@/lib/actions/conflict-checks";
import { btnPrimary, inputCls } from "./ui";

type Action = (prev: CheckFormState, fd: FormData) => Promise<CheckFormState>;

// Record the decision for the names just searched (F035). Note required for a Potential conflict.
export default function ConflictDecisionForm({ action, names, hitCount }: { action: Action; names: string[]; hitCount: number }) {
  const [state, formAction, pending] = useActionState<CheckFormState, FormData>(action, {});
  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-3" aria-label="Record conflict check">
      <input type="hidden" name="names" value={names.join("\n")} />
      <fieldset className="flex flex-col gap-[6px]">
        <legend className="pb-[6px] text-[12px] font-medium leading-4 text-body">Decision</legend>
        <div className="flex gap-2" role="radiogroup">
          {([["cleared", "Cleared · no conflict"], ["potential", "Potential conflict"]] as const).map(([value, label]) => (
            <label key={value} className="flex h-9 grow cursor-pointer items-center gap-[10px] rounded-[8px] border border-input bg-panel px-3 text-[14px] text-body has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:font-medium has-[:checked]:text-ink">
              <input type="radio" name="decision" value={value} defaultChecked={value === (hitCount ? "potential" : "cleared")} className="accent-primary" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-[6px]">
        <label htmlFor="conflict-note" className="text-[12px] font-medium leading-4 text-body">Note</label>
        <textarea id="conflict-note" name="note" rows={2} placeholder="What you reviewed and why" className={`${inputCls} h-auto py-2`} />
      </div>
      {state.error && <p role="alert" className="text-[12px] text-danger">{state.error}</p>}
      <div><button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Record conflict check"}</button></div>
    </form>
  );
}
