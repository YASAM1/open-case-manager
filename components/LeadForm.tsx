"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createLead } from "@/lib/actions/leads";
import { CONTACT_PREFERENCES } from "@/lib/form-fields";
import { CASE_TYPES, CASE_TYPE_KEYS, LEAD_STATUSES } from "@/lib/domain";
import type { FormState, LeadEditValues } from "@/lib/validation";
import { Field, Input, Select, btnPrimary, btnSecondary, inputCls } from "./ui";

// Keep a record's current value selectable even if it was renamed or archived since.
const withCurrent = (list: string[], current?: string) => (current && !list.includes(current) ? [...list, current] : list);

type Action = (prev: FormState<LeadEditValues>, fd: FormData) => Promise<FormState<LeadEditValues>>;

// Without `initial` this is the create form; with it, the edit form (adds status and notes).
export default function LeadForm({ action: editAction, initial, sources }: { action?: Action; initial?: Record<keyof LeadEditValues, string>; sources: string[] }) {
  const editing = !!initial;
  const [state, action, pending] = useActionState<FormState<LeadEditValues>, FormData>(editAction ?? (createLead as Action), {});
  const e = state.errors ?? {};
  const v: Partial<Record<keyof LeadEditValues, string>> = { ...(initial ?? {}), ...(state.values ?? {}) };

  return (
    <form key={state.attempt ?? 0} action={action} noValidate className="flex max-w-[640px] flex-col gap-5">
      <Field label="Name" htmlFor="name" error={e.name}>
        <Input id="name" name="name" defaultValue={v.name} error={e.name} autoComplete="off" />
      </Field>
      <Field label="Best way to reach" htmlFor="contactPreference" error={e.contactPreference}>
        <Select id="contactPreference" name="contactPreference" defaultValue={v.contactPreference ?? ""} error={e.contactPreference}>
          <option value="">Not recorded</option>
          {(Object.keys(CONTACT_PREFERENCES) as (keyof typeof CONTACT_PREFERENCES)[]).map((k) => <option key={k} value={k}>{CONTACT_PREFERENCES[k]}</option>)}
        </Select>
      </Field>
      <Field label="Additional client" htmlFor="additionalClientName" error={e.additionalClientName} hint="Optional · for example, a spouse who is also a client">
        <Input id="additionalClientName" name="additionalClientName" defaultValue={v.additionalClientName} error={e.additionalClientName} autoComplete="off" />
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

      <div className="grid grid-cols-2 gap-4">
        <Field label="Source" htmlFor="referralSource" error={e.referralSource} hint="How did they find us?">
          <Select id="referralSource" name="referralSource" defaultValue={v.referralSource ?? ""} error={e.referralSource}>
            <option value="">Not recorded</option>
            {withCurrent(sources, initial?.referralSource).map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
        </Field>
        <Field label="Referred by" htmlFor="referredBy" error={e.referredBy} hint="Optional · a person or firm">
          <Input id="referredBy" name="referredBy" defaultValue={v.referredBy} error={e.referredBy} autoComplete="off" />
        </Field>
      </div>

      {editing && (
        <>
          <Field label="Status" htmlFor="status" error={e.status}>
            <Select id="status" name="status" defaultValue={v.status} error={e.status}>
              {LEAD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </Field>
          <Field label="Notes" htmlFor="notes" error={e.notes}>
            <textarea id="notes" name="notes" defaultValue={v.notes} rows={3} className={`${inputCls} h-auto py-2`} />
          </Field>
        </>
      )}

      <div className="flex items-center gap-2 pt-2">
        <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : "Save"}</button>
        <Link href="/leads" className={btnSecondary}>Cancel</Link>
      </div>
    </form>
  );
}
