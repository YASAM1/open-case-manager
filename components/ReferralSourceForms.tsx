"use client";

import { useActionState, useState } from "react";
import type { SourceState } from "@/lib/actions/referral-sources";
import { btnPrimary, btnSecondary, inputCls } from "./ui";

type Action = (prev: SourceState, fd: FormData) => Promise<SourceState>;

export function AddSourceForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState<SourceState, FormData>(action, {});
  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex max-w-[520px] flex-col gap-2" aria-label="Add referral source">
      <div className="flex gap-2">
        <label htmlFor="new-source" className="sr-only">New referral source</label>
        <input id="new-source" name="label" placeholder="New source, e.g. Podcast" className={inputCls} autoComplete="off" />
        <button type="submit" className={`${btnPrimary} shrink-0 whitespace-nowrap`} disabled={pending}>+ Add source</button>
      </div>
      {state.error && <p role="alert" className="text-[12px] text-danger">{state.error}</p>}
    </form>
  );
}

export function RenameSource({ action, label }: { action: Action; label: string }) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState<SourceState, FormData>(async (p, fd) => {
    const r = await action(p, fd);
    if (r.ok) setEditing(false);
    return r;
  }, {});
  if (!editing) return <button type="button" className={btnSecondary} onClick={() => setEditing(true)} aria-label={`Rename ${label}`}>Rename</button>;
  return (
    <form action={formAction} className="flex items-center gap-2" aria-label={`Rename ${label}`}>
      <input name="label" defaultValue={label} aria-label="New name" className={`${inputCls} h-8 w-[200px]`} autoFocus autoComplete="off" />
      <button type="submit" className={btnPrimary} disabled={pending}>Save</button>
      <button type="button" className={btnSecondary} onClick={() => setEditing(false)}>Cancel</button>
      {state.error && <span role="alert" className="text-[12px] text-danger">{state.error}</span>}
    </form>
  );
}
