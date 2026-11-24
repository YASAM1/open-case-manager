"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { UploadState } from "@/lib/actions/documents";
import { DOCUMENT_ACCEPT, checkFileBasics, formatBytes } from "@/lib/document-rules";
import { dialogCls } from "./AddPersonDialog";
import { btnPrimary, btnSecondary } from "./ui";

type Action = (prev: UploadState, fd: FormData) => Promise<UploadState>;

// F047: on-page dialog to upload a document to a matter. The browser checks type and size first so a
// too-big file never leaves the computer; the server checks again (including the file's contents).
export default function UploadDocumentDialog({ action, trigger = "+ Upload", title = "Upload document", triggerClassName = btnSecondary }: { action: Action; trigger?: string; title?: string; triggerClassName?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState<UploadState, FormData>(action, {});
  const [picked, setPicked] = useState<{ name: string; size: number } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  // Every server reply remounts the form (empty file input), so forget the picked file too.
  useEffect(() => { setPicked(null); setLocalError(null); if (state.ok) ref.current?.close(); }, [state.ok, state.attempt]);
  const error = localError ?? (state.ok ? null : state.error);

  return (
    <>
      <button type="button" className={triggerClassName} onClick={() => { setLocalError(null); setPicked(null); ref.current?.showModal(); }}>{trigger}</button>
      <dialog ref={ref} aria-labelledby="upload-title" className={dialogCls}>
        <form
          key={state.attempt ?? 0}
          action={formAction}
          noValidate
          onSubmit={(e) => { if (localError || !picked) { e.preventDefault(); if (!picked) setLocalError("Choose a file to upload."); } }}
          className="flex flex-col gap-4 p-[18px]"
        >
          <h2 id="upload-title" className="text-[14px] font-semibold leading-[18px]">{title}</h2>
          <label className="flex cursor-pointer flex-col items-center gap-1 rounded-[10px] border border-dashed border-input bg-card-soft px-4 py-6 text-center hover:border-primary">
            <span className="text-[13px] font-medium leading-4 text-ink">{picked ? picked.name : "Choose a file"}</span>
            <span className="text-[12px] leading-4 text-muted">{picked ? formatBytes(picked.size) : "PDF, Word (.docx), PNG or JPG · up to 10 MB"}</span>
            <input
              type="file"
              name="file"
              accept={DOCUMENT_ACCEPT}
              aria-label="Document file"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "upload-error" : undefined}
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                setPicked(f ? { name: f.name, size: f.size } : null);
                setLocalError(f ? checkFileBasics(f.name, f.size) : null);
              }}
            />
          </label>
          {error && <p id="upload-error" role="alert" className="text-[12px] leading-4 text-danger">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={pending || !!localError}>{pending ? "Uploading…" : "Upload"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
