"use client";

import { useActionState } from "react";
import type { CheckFormState } from "@/lib/actions/conflict-checks";
import { btnPrimary, inputCls } from "./ui";

type Action = (prev: CheckFormState, fd: FormData) => Promise<CheckFormState>;

// F036: attorney/admin approval of a Potential conflict, with a required note.
export default function ApproveConflictForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState<CheckFormState, FormData>(action, {});
  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-2" aria-label="Approve potential conflict">
      <label htmlFor="approval-note" className="text-[12px] font-medium leading-4 text-body">Approval note (attorney or admin)</label>
      <textarea id="approval-note" name="approvalNote" rows={2} className={`${inputCls} h-auto py-2`} />
      {state.error && <p role="alert" className="text-[12px] text-danger">{state.error}</p>}
      <div><button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Approve and allow opening"}</button></div>
    </form>
  );
}
