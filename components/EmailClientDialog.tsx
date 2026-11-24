"use client";

import { useActionState, useEffect, useRef } from "react";
import type { EmailFormState } from "@/lib/actions/emails";
import { dialogCls } from "./AddPersonDialog";
import { Field, Input, btnPrimary, btnSecondary, inputCls } from "./ui";

type Action = (prev: EmailFormState, fd: FormData) => Promise<EmailFormState>;

// F054: write and send an email from a matter. Sent only when the person clicks Send.
export default function EmailClientDialog({ action, defaultTo, connectedAs }: { action: Action; defaultTo: string; connectedAs: string | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState<EmailFormState, FormData>(action, {});
  const e = state.errors ?? {};
  const v = state.ok ? {} : state.values ?? {};
  useEffect(() => { if (state.ok) ref.current?.close(); }, [state.ok, state.attempt]);

  return (
    <>
      <button type="button" className={btnSecondary} onClick={() => ref.current?.showModal()}>Email client</button>
      <dialog ref={ref} aria-labelledby="email-title" className={`${dialogCls} w-[560px]`}>
        <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-4 p-[18px]">
          <div className="flex flex-col gap-1">
            <h2 id="email-title" className="text-[14px] font-semibold leading-[18px]">Email client</h2>
            <p className="text-[12px] leading-4 text-muted">{connectedAs ? <>Sends from <strong className="font-medium text-body">{connectedAs}</strong> and adds it to the timeline.</> : "Gmail isn't connected, so this can't be sent. Use Log email instead."}</p>
          </div>
          {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}
          <Field label="To" htmlFor="email-to" error={e.to}>
            <Input id="email-to" name="to" type="email" defaultValue={v.to ?? defaultTo} error={e.to} autoComplete="off" />
          </Field>
          <Field label="Subject" htmlFor="email-subject" error={e.subject}>
            <Input id="email-subject" name="subject" defaultValue={v.subject} error={e.subject} autoComplete="off" />
          </Field>
          <Field label="Message" htmlFor="email-body" error={e.body}>
            <textarea id="email-body" name="body" rows={8} defaultValue={v.body} aria-invalid={e.body ? true : undefined} className={`${inputCls} h-auto resize-y py-2 leading-5 ${e.body ? "border-danger" : ""}`} />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={pending || !connectedAs}>{pending ? "Sending…" : "Send"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
