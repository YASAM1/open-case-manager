"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { FormState, MatterEditValues } from "@/lib/validation";
import FeeFields from "./FeeFields";
import IncidentFields from "./IncidentFields";
import { Field, Input, Select, btnPrimary, btnSecondary, inputCls } from "./ui";

type Option = { id: string; name: string };
type FeeKey = "hourlyRate" | "feeType" | "contingencyPct" | "contingencySuitPct" | "flatFee"; // attorneys/admins only
type Action = (prev: FormState<MatterEditValues>, fd: FormData) => Promise<FormState<MatterEditValues>>;

export default function MatterEditForm({
  action, initial, attorneys, paralegals, cancelHref, number, caseTypeLabel, canSetRate, stages, sources,
}: {
  sources: string[]; // shared referral-source list (F122)
  canSetRate: boolean;
  stages: readonly string[];
  action: Action;
  initial: Record<Exclude<keyof MatterEditValues, FeeKey>, string> & Partial<Record<FeeKey, string>>;
  attorneys: Option[];
  paralegals: Option[];
  cancelHref: string;
  number: string;
  caseTypeLabel: string;
}) {
  const [state, formAction, pending] = useActionState<FormState<MatterEditValues>, FormData>(action, {});
  const e = state.errors ?? {};
  const v = { ...initial, ...(state.values ?? {}) };

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex max-w-[640px] flex-col gap-5">
      {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}

      <div className="grid grid-cols-2 gap-4">
        <Field label="Matter number" htmlFor="number" hint="Assigned automatically · can't be changed">
          <Input id="number" value={number} readOnly disabled />
        </Field>
        <Field label="Case type" htmlFor="caseType" hint="Fixed once the matter is opened">
          <Input id="caseType" value={caseTypeLabel} readOnly disabled />
        </Field>
      </div>

      <Field label="Matter name" htmlFor="matterName" error={e.matterName}>
        <Input id="matterName" name="matterName" defaultValue={v.matterName} error={e.matterName} autoComplete="off" />
      </Field>

      <IncidentFields incidentDate={v.incidentDate} governmentDefendant={v.governmentDefendant} error={e.incidentDate} />

      <Field label="Stage" htmlFor="stage" error={e.stage} hint={`${caseTypeLabel} stages`}>
        <Select id="stage" name="stage" defaultValue={v.stage} error={e.stage}>
          {stages.map((st) => <option key={st} value={st}>{st}</option>)}
        </Select>
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Attorney" htmlFor="attorneyId" error={e.attorneyId}>
          <Select id="attorneyId" name="attorneyId" defaultValue={v.attorneyId} error={e.attorneyId}>
            {attorneys.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </Field>
        <Field label="Paralegal" htmlFor="paralegalId" error={e.paralegalId}>
          <Select id="paralegalId" name="paralegalId" defaultValue={v.paralegalId} error={e.paralegalId}>
            <option value="">Not assigned</option>
            {paralegals.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Referral source" htmlFor="referralSource" error={e.referralSource}>
          <Select id="referralSource" name="referralSource" defaultValue={v.referralSource} error={e.referralSource}>
            <option value="">Not recorded</option>
            {(initial.referralSource && !sources.includes(initial.referralSource) ? [...sources, initial.referralSource] : sources).map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
        </Field>
        <Field label="Referred by" htmlFor="referredBy" error={e.referredBy}>
          <Input id="referredBy" name="referredBy" defaultValue={v.referredBy} error={e.referredBy} autoComplete="off" />
        </Field>
      </div>

      {canSetRate && (
        <FeeFields
          key={state.attempt ?? 0}
          initial={{ feeType: v.feeType ?? "", contingencyPct: v.contingencyPct ?? "", contingencySuitPct: v.contingencySuitPct ?? "", flatFee: v.flatFee ?? "", hourlyRate: v.hourlyRate ?? "" }}
          errors={e}
        />
      )}

      <Field label="Summary" htmlFor="description" error={e.description}>
        <textarea id="description" name="description" defaultValue={v.description} rows={3} className={`${inputCls} h-auto py-2`} />
      </Field>

      <div className="flex items-center gap-2 pt-2">
        <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
        <Link href={cancelHref} className={btnSecondary}>Cancel</Link>
      </div>
    </form>
  );
}
