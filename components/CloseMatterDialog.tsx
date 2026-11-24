"use client";

import { useEffect, useRef, useState } from "react";
import { OUTCOMES } from "@/lib/domain";
import type { ClosingInput } from "@/lib/actions/matters";
import { btnPrimary, btnSecondary, inputCls } from "./ui";

// F123: on-page dialog (never window.prompt) shown when a card is dropped in Closed.
export default function CloseMatterDialog({ matterName, onSave, onCancel }: {
  matterName: string;
  onSave: (closing: ClosingInput) => Promise<string | null>; // returns an error message, or null when saved
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const today = new Date().toLocaleDateString("en-CA");

  useEffect(() => { ref.current?.showModal(); }, []);

  async function submit(fd: FormData) {
    setPending(true);
    setError(null);
    const err = await onSave({ outcome: String(fd.get("outcome") ?? ""), amount: String(fd.get("amount") ?? ""), closedOn: String(fd.get("closedOn") ?? "") });
    setPending(false);
    if (err) setError(err);
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="close-title"
      onCancel={(e) => { e.preventDefault(); onCancel(); }}
      className="m-auto w-[440px] max-w-[calc(100vw-32px)] rounded-[12px] border border-line bg-panel p-0 text-ink shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D] backdrop:bg-ink/20"
    >
      <form action={submit} noValidate className="flex flex-col gap-4 p-[18px]">
        <div className="flex flex-col gap-1">
          <h2 id="close-title" className="text-[14px] font-semibold leading-[18px]">Close {matterName}</h2>
          <p className="text-[13px] leading-[19px] text-body">Record how the matter ended. Statute-of-limitations reminders stop once it&apos;s closed.</p>
        </div>
        <div className="flex flex-col gap-[6px]">
          <label htmlFor="outcome" className="text-[12px] font-medium leading-4 text-body">Outcome</label>
          <select id="outcome" name="outcome" defaultValue="" className={inputCls}>
            <option value="" disabled>Choose an outcome</option>
            {Object.entries(OUTCOMES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-[6px]">
            <label htmlFor="amount" className="text-[12px] font-medium leading-4 text-body">Amount (USD)</label>
            <input id="amount" name="amount" inputMode="decimal" placeholder="85,000" className={`${inputCls} font-mono`} autoComplete="off" />
          </div>
          <div className="flex flex-col gap-[6px]">
            <label htmlFor="closedOn" className="text-[12px] font-medium leading-4 text-body">Closing date</label>
            <input id="closedOn" name="closedOn" type="date" defaultValue={today} max={today} className={inputCls} />
          </div>
        </div>
        {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={btnSecondary} onClick={onCancel} disabled={pending}>Cancel</button>
          <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Close matter"}</button>
        </div>
      </form>
    </dialog>
  );
}
