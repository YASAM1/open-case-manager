"use client";

import { useActionState, useEffect, useRef } from "react";
import type { LogEmailState } from "@/lib/actions/emails";
import { dialogCls } from "./AddPersonDialog";
import { Field, Input, btnPrimary, btnSecondary, inputCls } from "./ui";

type Action = (prev: LogEmailState, fd: FormData) => Promise<LogEmailState>;

// F055: record an email by hand on a matter. Nothing is sent.
export default function LogEmailDialog({ action, defaultOther }: { action: Action; defaultOther: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState<LogEmailState, FormData>(action, {});
  const e = state.errors ?? {};
  const v = state.ok ? {} : state.values ?? {};
  const today = new Date().toLocaleDateString("en-CA");
  useEffect(() => { if (state.ok) ref.current?.close(); }, [state.ok, state.attempt]);

  return (
    <>
      <button type="button" className={btnSecondary} onClick={() => ref.current?.showModal()}>Log email</button>
      <dialog ref={ref} aria-labelledby="log-email-title" className={`${dialogCls} w-[560px]`}>
        <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-4 p-[18px]">
          <div className="flex flex-col gap-1">
            <h2 id="log-email-title" className="text-[14px] font-semibold leading-[18px]">Log email</h2>
            <p className="text-[12px] leading-4 text-muted">Records an email on the timeline. Nothing is sent.</p>
          </div>
          {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}
          <fieldset className="flex flex-col gap-[6px]">
            <legend className="pb-[6px] text-[12px] font-medium leading-4 text-body">Direction</legend>
            <div className="flex gap-2">
              {([["inbound", "Received from client"], ["outbound", "Sent to client"]] as const).map(([val, label]) => (
                <label key={val} className="flex h-9 grow cursor-pointer items-center gap-[10px] rounded-[8px] border border-input px-3 text-[14px] text-body has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:font-medium has-[:checked]:text-ink">
                  <input type="radio" name="direction" value={val} defaultChecked={(v.direction ?? "inbound") === val} className="accent-primary" />
                  {label}
                </label>
              ))}
            </div>
            {e.direction && <p role="alert" className="text-[12px] leading-4 text-danger">{e.direction}</p>}
          </fieldset>
          <div className="grid grid-cols-[1fr_160px] gap-4">
            <Field label="Client's email address" htmlFor="log-other" error={e.other}>
              <Input id="log-other" name="other" type="email" defaultValue={v.other ?? defaultOther} error={e.other} autoComplete="off" />
            </Field>
            <Field label="Date" htmlFor="log-date" error={e.date}>
              <Input id="log-date" name="date" type="date" max={today} defaultValue={v.date ?? today} error={e.date} />
            </Field>
          </div>
          <Field label="Subject" htmlFor="log-subject" error={e.subject}>
            <Input id="log-subject" name="subject" defaultValue={v.subject} error={e.subject} autoComplete="off" />
          </Field>
          <Field label="Email text" htmlFor="log-body" error={e.body}>
            <textarea id="log-body" name="body" rows={7} defaultValue={v.body} aria-invalid={e.body ? true : undefined} className={`${inputCls} h-auto resize-y py-2 leading-5 ${e.body ? "border-danger" : ""}`} />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Log email"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
