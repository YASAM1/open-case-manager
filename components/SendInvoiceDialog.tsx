"use client";

import { useActionState, useEffect, useRef } from "react";
import type { SendInvoiceState } from "@/lib/actions/invoices";
import { dialogCls } from "./AddPersonDialog";
import { Field, Input, btnPrimary, btnSecondary, inputCls } from "./ui";

type Action = (prev: SendInvoiceState, fd: FormData) => Promise<SendInvoiceState>;

// F060: email the invoice PDF. Sent only when the person clicks Send.
export default function SendInvoiceDialog({ action, defaultTo, defaultSubject, defaultBody, fileName, connectedAs }: {
  action: Action; defaultTo: string; defaultSubject: string; defaultBody: string; fileName: string; connectedAs: string | null;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState<SendInvoiceState, FormData>(action, {});
  const e = state.errors ?? {};
  const v = state.ok ? {} : state.values ?? {};
  useEffect(() => { if (state.ok) ref.current?.close(); }, [state.ok, state.attempt]);

  return (
    <>
      <button type="button" className={btnPrimary} onClick={() => ref.current?.showModal()}>Send invoice</button>
      <dialog ref={ref} aria-labelledby="send-invoice-title" className={`${dialogCls} w-[560px]`}>
        <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-4 p-[18px]">
          <div className="flex flex-col gap-1">
            <h2 id="send-invoice-title" className="text-[14px] font-semibold leading-[18px]">Send invoice</h2>
            <p className="text-[12px] leading-4 text-muted">{connectedAs ? <>Sends from <strong className="font-medium text-body">{connectedAs}</strong> with <strong className="font-medium text-body">{fileName}</strong> attached, then marks the invoice Sent.</> : "Gmail isn't connected, so the invoice can't be emailed. Ask an admin to connect it."}</p>
          </div>
          {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}
          <Field label="To" htmlFor="inv-to" error={e.to}>
            <Input id="inv-to" name="to" type="email" defaultValue={v.to ?? defaultTo} error={e.to} autoComplete="off" />
          </Field>
          <Field label="Subject" htmlFor="inv-subject" error={e.subject}>
            <Input id="inv-subject" name="subject" defaultValue={v.subject ?? defaultSubject} error={e.subject} autoComplete="off" />
          </Field>
          <Field label="Message" htmlFor="inv-body" error={e.body}>
            <textarea id="inv-body" name="body" rows={6} defaultValue={v.body ?? defaultBody} className={`${inputCls} h-auto resize-y py-2 leading-5 ${e.body ? "border-danger" : ""}`} />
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
