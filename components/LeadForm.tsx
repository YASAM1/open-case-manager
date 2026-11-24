"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createLead } from "@/app/leads/actions";
import { CASE_TYPES, CASE_TYPE_KEYS, REFERRAL_SOURCES } from "@/lib/domain";
import type { FormState, LeadFormValues } from "@/lib/validation";
import { Field, Input, Select, btnPrimary, btnSecondary } from "./ui";

export default function LeadForm() {
  const [state, action, pending] = useActionState<FormState<LeadFormValues>, FormData>(createLead, {});
  const e = state.errors ?? {};
  const v = state.values ?? {};

  return (
    <form key={state.attempt ?? 0} action={action} noValidate className="flex max-w-[640px] flex-col gap-5">
      <Field label="Name" htmlFor="name" error={e.name}>
        <Input id="name" name="name" defaultValue={v.name} error={e.name} autoComplete="off" />
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Email" htmlFor="email" error={e.email}>
          <Input id="email" name="email" type="email" defaultValue={v.email} error={e.email} autoComplete="off" />
        </Field>
        <Field label="Phone" htmlFor="phone" error={e.phone}>
          <Input id="phone" name="phone" type="tel" defaultValue={v.phone} error={e.phone} autoComplete="off" />
        </Field>
      </div>

      <fieldset className="flex flex-col gap-[6px]">
        <legend className="pb-[6px] text-[12px] font-medium leading-4 text-body">Case type</legend>
        <div className="flex gap-2">
          {CASE_TYPE_KEYS.map((k) => (
            <label
              key={k}
              className="flex h-9 grow cursor-pointer items-center gap-[10px] rounded-[8px] border border-input px-3 text-[14px] text-body has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:font-medium has-[:checked]:text-ink"
            >
              <input type="radio" name="caseType" value={k} defaultChecked={v.caseType === k} className="accent-primary" />
              {CASE_TYPES[k]}
            </label>
          ))}
        </div>
        {e.caseType && <p role="alert" className="text-[12px] leading-4 text-danger">{e.caseType}</p>}
      </fieldset>

      <Field label="Source" htmlFor="referralSource" error={e.referralSource} hint="How did they find us?">
        <Select id="referralSource" name="referralSource" defaultValue={v.referralSource ?? ""} error={e.referralSource}>
          <option value="">Not recorded</option>
          {REFERRAL_SOURCES.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </Select>
      </Field>

      <div className="flex items-center gap-2 pt-2">
        <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <Link href="/leads" className={btnSecondary}>Cancel</Link>
      </div>
    </form>
  );
}
