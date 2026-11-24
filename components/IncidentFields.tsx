import { Field, Input } from "./ui";

// F125: incident date + government defendant, shared by the new and edit matter forms.
export default function IncidentFields({ incidentDate, governmentDefendant, error }: { incidentDate?: string; governmentDefendant?: string; error?: string }) {
  return (
    <div className="grid grid-cols-2 items-start gap-4">
      <Field label="Incident date" htmlFor="incidentDate" error={error} hint="Personal Injury: used to suggest the statute-of-limitations date">
        <Input id="incidentDate" name="incidentDate" type="date" max={new Date().toLocaleDateString("en-CA")} defaultValue={incidentDate} error={error} />
      </Field>
      <label className="mt-[22px] flex h-9 cursor-pointer items-center gap-[10px] rounded-[8px] border border-input px-3 text-[14px] text-body has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:text-ink">
        <input type="checkbox" name="governmentDefendant" defaultChecked={governmentDefendant === "on" || governmentDefendant === "true"} className="accent-primary" />
        Government defendant
      </label>
    </div>
  );
}
