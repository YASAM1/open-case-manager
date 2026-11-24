"use client";

import { useRef, useState, useTransition } from "react";
import type { RequestResult } from "@/lib/actions/form-requests";
import { dialogCls } from "./AddPersonDialog";
import { Field, Select, btnPrimary, btnSecondary, inputCls } from "./ui";

// F067/F068: pick a form, create its private link for this record, and copy it. No email or SMS is sent.
export default function RequestFormDialog({ create, forms, label = "+ Request form" }: {
  create: (formId: string) => Promise<RequestResult>;
  forms: { id: string; title: string }[];
  label?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [formId, setFormId] = useState(forms[0]?.id ?? "");
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <>
      <button type="button" className={btnSecondary} onClick={() => { setLink(null); setCopied(false); setError(null); ref.current?.showModal(); }}>{label}</button>
      <dialog ref={ref} aria-labelledby="request-title" className={dialogCls}>
        <div className="flex flex-col gap-4 p-[18px]">
          <div className="flex flex-col gap-1">
            <h2 id="request-title" className="text-[14px] font-semibold leading-[18px]">Request a form</h2>
            <p className="text-[12px] leading-4 text-muted">Creates a private link for this record. Copy it and send it yourself — the app never emails or texts it.</p>
          </div>
          {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
          {!link ? (
            <>
              <Field label="Form" htmlFor="request-form">
                <Select id="request-form" value={formId} onChange={(e) => setFormId(e.target.value)} disabled={!forms.length}>
                  {forms.length ? forms.map((f) => <option key={f.id} value={f.id}>{f.title}</option>) : <option value="">No forms yet — build one in Forms</option>}
                </Select>
              </Field>
              <div className="flex justify-end gap-2">
                <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={pending || !formId}
                  onClick={() => start(async () => {
                    const r = await create(formId);
                    if (!r.ok) { setError(r.error); return; }
                    setError(null);
                    setLink(`${window.location.origin}/r/${r.token}`);
                  })}
                >
                  {pending ? "Creating…" : "Create link"}
                </button>
              </div>
            </>
          ) : (
            <>
              <Field label="Private link" htmlFor="request-link" hint="Anyone with this link can fill in the form once.">
                <input id="request-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} className={`${inputCls} font-mono text-[12px]`} />
              </Field>
              <div className="flex justify-end gap-2">
                <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Done</button>
                <button
                  type="button"
                  className={btnPrimary}
                  onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setError("Copy didn't work here. Select the link and copy it."); } }}
                >
                  {copied ? "Copied" : "Copy link"}
                </button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
