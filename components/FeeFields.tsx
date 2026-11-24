"use client";

import { useState } from "react";
import { FEE_TYPES, type FeeType } from "@/lib/fees";
import { Field, Input, Select } from "./ui";

type Errors = Partial<Record<"feeType" | "contingencyPct" | "contingencySuitPct" | "flatFee" | "hourlyRate", string>>;

// F127: fee arrangement on Edit matter (attorneys and admins only). Shows only the amounts the chosen type needs.
export default function FeeFields({ initial, errors }: { initial: Record<"feeType" | "contingencyPct" | "contingencySuitPct" | "flatFee" | "hourlyRate", string>; errors: Errors }) {
  const [type, setType] = useState<FeeType | "">((initial.feeType as FeeType) || "");
  const e = errors;
  return (
    <fieldset className="flex flex-col gap-4 rounded-[12px] border border-line bg-card-soft p-[14px]">
      <legend className="px-1 text-[12px] font-medium leading-4 text-body">Fee arrangement</legend>
      <Field label="Fee type" htmlFor="feeType" error={e.feeType}>
        <Select id="feeType" name="feeType" value={type} onChange={(ev) => setType(ev.target.value as FeeType | "")} error={e.feeType}>
          <option value="">Not set</option>
          {(Object.keys(FEE_TYPES) as FeeType[]).map((k) => <option key={k} value={k}>{FEE_TYPES[k]}</option>)}
        </Select>
      </Field>
      {type === "contingency" && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="Contingency %" htmlFor="contingencyPct" error={e.contingencyPct} hint="Before suit is filed, e.g. 33">
            <Input id="contingencyPct" name="contingencyPct" inputMode="decimal" defaultValue={initial.contingencyPct} error={e.contingencyPct} autoComplete="off" />
          </Field>
          <Field label="Higher % if suit is filed" htmlFor="contingencySuitPct" error={e.contingencySuitPct} hint="Optional · applies in Litigation, e.g. 40">
            <Input id="contingencySuitPct" name="contingencySuitPct" inputMode="decimal" defaultValue={initial.contingencySuitPct} error={e.contingencySuitPct} autoComplete="off" />
          </Field>
        </div>
      )}
      {(type === "flat" || type === "flat_hourly" || type === "hourly") && (
        <div className="grid grid-cols-2 gap-4">
          {(type === "flat" || type === "flat_hourly") && (
            <Field label="Flat fee" htmlFor="flatFee" error={e.flatFee} hint="Dollars, e.g. 4,500">
              <Input id="flatFee" name="flatFee" inputMode="decimal" defaultValue={initial.flatFee} error={e.flatFee} autoComplete="off" />
            </Field>
          )}
          {(type === "hourly" || type === "flat_hourly") && (
            <Field label="Hourly rate" htmlFor="hourlyRate" error={e.hourlyRate} hint="Dollars per hour, e.g. 325">
              <Input id="hourlyRate" name="hourlyRate" inputMode="decimal" defaultValue={initial.hourlyRate} error={e.hourlyRate} autoComplete="off" />
            </Field>
          )}
        </div>
      )}
    </fieldset>
  );
}
