"use client";

import { useRef, useState, useTransition } from "react";
import { saveSpend } from "@/lib/actions/marketing";
import { dialogCls } from "./AddPersonDialog";
import { Field, Input, Select, btnPrimary, btnSecondary } from "./ui";

// F089: "+ Add spend" — any month, any channel from the shared list.
export default function AddSpendDialog({ channels, months, defaultMonth }: { channels: string[]; months: { value: string; label: string }[]; defaultMonth: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" onClick={() => { setError(null); ref.current?.showModal(); }} className="flex h-8 items-center rounded-[8px] bg-ink px-3 text-[13px] font-medium text-panel">+ Add spend</button>
      <dialog ref={ref} aria-labelledby="spend-title" className={dialogCls}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const r = await saveSpend(String(fd.get("month")), String(fd.get("channel")), String(fd.get("amount")));
              if (!r.ok) { setError(r.error); return; }
              ref.current?.close();
            });
          }}
          className="flex flex-col gap-4 p-[18px]"
        >
          <h2 id="spend-title" className="text-[14px] font-semibold leading-[18px]">Add ad spend</h2>
          {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Month" htmlFor="spend-month">
              <Select id="spend-month" name="month" defaultValue={defaultMonth}>{months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</Select>
            </Field>
            <Field label="Channel" htmlFor="spend-channel">
              <Select id="spend-channel" name="channel" defaultValue={channels[0]}>{channels.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
            </Field>
          </div>
          <Field label="Amount" htmlFor="spend-amount" hint="Dollars for the whole month, e.g. 11,200. Replaces any amount already entered.">
            <Input id="spend-amount" name="amount" inputMode="decimal" autoComplete="off" />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Save spend"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
