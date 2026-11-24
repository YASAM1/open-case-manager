"use client";

import { useActionState } from "react";
import { btnPrimary, inputCls } from "./ui";

type Action = (prev: { error?: string; attempt?: number }, fd: FormData) => Promise<{ error?: string; attempt?: number }>;

// F125: attorney/admin confirms the suggested SOL date or enters a different one.
export default function SolConfirmForm({ action, value, confirmed }: { action: Action; value: string; confirmed: boolean }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-wrap items-end gap-2" aria-label="Confirm statute of limitations">
      <div className="flex flex-col gap-[6px]">
        <label htmlFor="solDate" className="text-[12px] font-medium leading-4 text-body">{confirmed ? "Change the date" : "Confirm or change the date"}</label>
        <input id="solDate" name="solDate" type="date" defaultValue={value} className={`${inputCls} h-8 w-[170px]`} />
      </div>
      <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : confirmed ? "Save date" : "Confirm date"}</button>
      {state.error && <p role="alert" className="w-full text-[12px] text-danger">{state.error}</p>}
    </form>
  );
}
