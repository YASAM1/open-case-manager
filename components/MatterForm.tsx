"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createMatter } from "@/lib/actions/matters";
import IncidentFields from "./IncidentFields";
import { CASE_TYPES, CASE_TYPE_KEYS } from "@/lib/domain";
import type { FormState, MatterFormValues } from "@/lib/validation";
import { Field, Input, Select, btnPrimary, btnSecondary } from "./ui";

export type AttorneyOption = { id: string; name: string };

export default function MatterForm({ attorneys, conflictCheckId, defaults, sources }: {
  attorneys: AttorneyOption[];
  sources: string[]; // shared referral-source list (F122)
  conflictCheckId: string; // the recorded check this matter opens under (F034)
  defaults?: Partial<Record<keyof MatterFormValues, string>>;
}) {
  const [state, action, pending] = useActionState<FormState<MatterFormValues>, FormData>(createMatter, {});
  const e = state.errors ?? {};
  const v = state.values ?? defaults ?? {};
  const [secondClient, setSecondClient] = useState(false);
  const showSecond = secondClient || !!v.additionalClientName;

  return (
    <form key={state.attempt ?? 0} action={action} noValidate className="flex max-w-[640px] flex-col gap-5">
      <input type="hidden" name="conflictCheckId" value={conflictCheckId} />
      {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}

      <Field label="Client name" htmlFor="clientName" error={e.clientName}>
        <Input id="clientName" name="clientName" defaultValue={v.clientName} error={e.clientName} autoComplete="off" />
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Client phone" htmlFor="clientPhone" error={e.clientPhone} hint="Any format · saved as (555) 010-1234">
          <Input id="clientPhone" name="clientPhone" type="tel" defaultValue={v.clientPhone} error={e.clientPhone} autoComplete="off" />
        </Field>
        <Field label="Client email" htmlFor="clientEmail" error={e.clientEmail}>
          <Input id="clientEmail" name="clientEmail" type="email" defaultValue={v.clientEmail} error={e.clientEmail} autoComplete="off" />
        </Field>
      </div>

      {showSecond ? (
        <Field label="Additional client name" htmlFor="additionalClientName" error={e.additionalClientName} hint="For example, a spouse who is also a client">
          <Input id="additionalClientName" name="additionalClientName" defaultValue={v.additionalClientName} error={e.additionalClientName} autoComplete="off" autoFocus={secondClient} />
        </Field>
      ) : (
        <button type="button" onClick={() => setSecondClient(true)} className="-mt-2 self-start text-[12px] font-medium leading-4 text-primary hover:underline">
          + Add another client
        </button>
      )}

      <Field label="Matter name" htmlFor="matterName" error={e.matterName} hint="For example: Rivera v. Coastline Freight">
        <Input id="matterName" name="matterName" defaultValue={v.matterName} error={e.matterName} autoComplete="off" />
      </Field>

      <fieldset className="flex flex-col gap-[6px]">
        <legend className="pb-[6px] text-[12px] font-medium leading-4 text-body">Case type</legend>
        <div className="flex gap-2" role="radiogroup" aria-invalid={e.caseType ? true : undefined}>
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

      <IncidentFields incidentDate={v.incidentDate} governmentDefendant={v.governmentDefendant} error={e.incidentDate} />

      <Field label="Opposing party" htmlFor="opposingParty" error={e.opposingParty} hint="Optional for now. Needed before the conflict check.">
        <Input id="opposingParty" name="opposingParty" defaultValue={v.opposingParty} error={e.opposingParty} autoComplete="off" />
      </Field>

      <Field label="Attorney" htmlFor="attorneyId" error={e.attorneyId}>
        <Select id="attorneyId" name="attorneyId" defaultValue={v.attorneyId ?? ""} error={e.attorneyId}>
          <option value="" disabled>Choose an attorney</option>
          {attorneys.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </Select>
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Referral source" htmlFor="referralSource" error={e.referralSource} hint="How did the client find us?">
          <Select id="referralSource" name="referralSource" defaultValue={v.referralSource ?? ""} error={e.referralSource}>
            <option value="">Not recorded</option>
            {sources.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </Select>
        </Field>
        <Field label="Referred by" htmlFor="referredBy" error={e.referredBy} hint="Optional · a person or firm">
          <Input id="referredBy" name="referredBy" defaultValue={v.referredBy} error={e.referredBy} autoComplete="off" />
        </Field>
      </div>

      {state.duplicate ? (
        <div role="alert" className="flex flex-col gap-3 rounded-[10px] bg-note px-[14px] py-3">
          <div className="flex items-start gap-[10px] text-[13px] leading-[19px] text-ink">
            <span className="mt-[6px] size-[7px] shrink-0 rounded-full bg-warn" aria-hidden />
            <span>
              <strong className="font-semibold">Possible duplicate.</strong>{" "}
              <Link href={`/matters/${state.duplicate.id}`} className="underline underline-offset-2">
                {state.duplicate.name} ({state.duplicate.number})
              </Link>{" "}
              already has this client and opposing party.
            </span>
          </div>
          <div className="flex gap-2 pl-[17px]">
            <Link href={`/matters/${state.duplicate.id}`} className={btnPrimary}>Open existing</Link>
            <button type="submit" name="createAnyway" value="1" className={btnSecondary} disabled={pending}>
              {pending ? "Saving…" : "Create anyway"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 pt-2">
          <button type="submit" className={btnPrimary} disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </button>
          <Link href="/matters" className={btnSecondary}>Cancel</Link>
        </div>
      )}
    </form>
  );
}
