"use client";

import { useActionState } from "react";
import type { NoteState } from "@/lib/actions/notes";
import { btnPrimary, inputCls } from "./ui";

type Action = (prev: NoteState, fd: FormData) => Promise<NoteState>;

// F046: "Add a note" box at the top of a matter's Activity timeline.
export default function NoteForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState<NoteState, FormData>(action, {});
  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-2 rounded-[12px] border border-line bg-card-soft p-[14px]">
      <label htmlFor="note-body" className="text-[12px] font-medium leading-4 text-body">Add a note</label>
      <textarea
        id="note-body"
        name="body"
        rows={3}
        defaultValue={state.ok ? "" : state.value}
        aria-invalid={state.error ? true : undefined}
        aria-describedby={state.error ? "note-error" : undefined}
        placeholder="What happened, what was decided, or what to remember"
        className={`${inputCls} h-auto resize-y bg-panel py-2 leading-5 ${state.error ? "border-danger" : ""}`}
      />
      <div className="flex items-center justify-between gap-3">
        {state.error ? <p id="note-error" role="alert" className="text-[12px] leading-4 text-danger">{state.error}</p> : <span className="text-[12px] leading-4 text-muted">Visible to everyone on the team.</span>}
        <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Add note"}</button>
      </div>
    </form>
  );
}
