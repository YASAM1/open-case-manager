"use client";

import { useRef, useTransition, type ReactNode } from "react";
import { btnPrimary, btnSecondary } from "./ui";

// On-page confirmation dialog (HTML <dialog>, never window.confirm — CLAUDE.md rule 6).
export default function ConfirmDialog({
  trigger, title, body, confirmLabel, onConfirm, triggerClassName = btnSecondary, confirmClassName = btnPrimary,
}: {
  confirmClassName?: string;
  trigger: ReactNode;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  triggerClassName?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();

  return (
    <>
      <button type="button" className={triggerClassName} onClick={() => ref.current?.showModal()}>
        {trigger}
      </button>
      <dialog
        ref={ref}
        aria-labelledby="confirm-title"
        className="m-auto w-[420px] max-w-[calc(100vw-32px)] rounded-[12px] border border-line bg-panel p-0 text-ink shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D] backdrop:bg-ink/20"
      >
        <div className="flex flex-col gap-3 p-[18px]">
          <h2 id="confirm-title" className="text-[14px] font-semibold leading-[18px]">{title}</h2>
          <div className="text-[13px] leading-[19px] text-body">{body}</div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()} disabled={pending}>
              Cancel
            </button>
            <button
              type="button"
              className={confirmClassName}
              disabled={pending}
              onClick={() => start(async () => { await onConfirm(); ref.current?.close(); })}
            >
              {pending ? "Working…" : confirmLabel}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
