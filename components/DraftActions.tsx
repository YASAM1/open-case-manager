"use client";

import { useRef, useState, useTransition } from "react";
import { approveDraft, rejectDraft } from "@/lib/actions/drafts";
import type { DraftContent } from "@/lib/ai/steps";
import { btnSecondary, inputCls } from "./ui";

// Paper v2 draft-card footer: Approve & save to matter (evergreen) · Edit · Reject (F031).
export default function DraftActions({ draftId, content, inputsCount, labels }: { draftId: string; content: DraftContent | null; inputsCount: number; labels?: { approve?: string; reject?: string } }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(() =>
    content ? [...content.sections.map((s) => `${s.heading} · ${s.detail}`), ...content.checks.map((c) => `Check: ${c}`)].join("\n") : "",
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const rejectRef = useRef<HTMLDialogElement>(null);

  const approve = () =>
    start(async () => {
      setError(null);
      const res = await approveDraft(draftId, editing ? text : null);
      if (!res.ok) setError(res.error);
    });
  const reject = () =>
    start(async () => {
      setError(null);
      const res = await rejectDraft(draftId, note);
      if (res.ok) rejectRef.current?.close();
      else setError(res.error);
    });

  return (
    <div className="flex w-full flex-col gap-3">
      {editing && (
        <div className="flex flex-col gap-[6px]">
          <label htmlFor={`edit-${draftId}`} className="text-[12px] font-medium leading-4 text-body">
            Edit the outline · one “Heading · detail” per line · start a line with “Check:” for things to confirm
          </label>
          <textarea id={`edit-${draftId}`} value={text} onChange={(e) => setText(e.target.value)} rows={12} className={`${inputCls} h-auto py-2 font-sans text-[13px] leading-[19px]`} />
        </div>
      )}
      {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
      <div className="flex items-center gap-2">
        <button type="button" onClick={approve} disabled={pending} className="inline-flex h-8 items-center rounded-[8px] bg-primary px-[14px] text-[13px] font-semibold leading-4 text-white hover:bg-primary/90 disabled:opacity-50">
          {pending ? "Saving…" : editing ? "Approve edited draft" : labels?.approve ?? "Approve & save to matter"}
        </button>
        <button type="button" onClick={() => setEditing((e) => !e)} disabled={pending} className={`${btnSecondary} px-[14px]`}>
          {editing ? "Cancel edit" : "Edit"}
        </button>
        <button type="button" onClick={() => rejectRef.current?.showModal()} disabled={pending} className={`${btnSecondary} px-[14px]`}>{labels?.reject ?? "Reject"}</button>
        <div className="grow" />
        <span className="text-[12px] leading-4 text-faint">Logged to audit trail · {inputsCount} inputs</span>
      </div>

      <dialog ref={rejectRef} aria-labelledby={`reject-${draftId}`} className="m-auto w-[420px] max-w-[calc(100vw-32px)] rounded-[12px] border border-line bg-panel p-0 text-ink shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D] backdrop:bg-ink/20">
        <div className="flex flex-col gap-3 p-[18px]">
          <h2 id={`reject-${draftId}`} className="text-[14px] font-semibold leading-[18px]">{labels?.reject ? `${labels.reject} this draft?` : "Reject this draft?"}</h2>
          <label htmlFor={`reject-note-${draftId}`} className="text-[12px] font-medium leading-4 text-body">Why? This goes in the audit log.</label>
          <textarea id={`reject-note-${draftId}`} value={note} onChange={(e) => setNote(e.target.value)} rows={3} className={`${inputCls} h-auto py-2`} />
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className={btnSecondary} onClick={() => rejectRef.current?.close()}>Cancel</button>
            <button type="button" onClick={reject} disabled={pending} className="inline-flex h-8 items-center rounded-[8px] bg-ink px-3 text-[13px] font-medium text-white disabled:opacity-50">{labels?.reject ?? "Reject draft"}</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
