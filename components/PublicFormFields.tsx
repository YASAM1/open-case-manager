import { CONTACT_PREFERENCES, type FormField } from "@/lib/form-fields";
import { inputCls } from "./ui";

// Renders a form's fields for the public page. A dropdown mapped to Referral source uses the shared list (F122).
export default function PublicFormFields({ fields, referralOptions, errors = {}, values = {} }: {
  fields: FormField[];
  referralOptions: string[];
  errors?: Record<string, string>;
  values?: Record<string, string>;
}) {
  return (
    <div className="flex flex-col gap-5">
      {fields.map((f) => {
        const id = `f-${f.id}`;
        const err = errors[f.id];
        const common = { id, name: f.id, required: f.required, "aria-invalid": err ? true : undefined, "aria-describedby": err ? `${id}-error` : undefined, defaultValue: values[f.id] };
        const options = f.mapTo === "referralSource" ? referralOptions : f.mapTo === "contactPreference" ? Object.values(CONTACT_PREFERENCES) : f.options ?? [];
        return (
          <div key={f.id} className="flex flex-col gap-[6px]" data-public-field={f.type}>
            <label htmlFor={id} className="text-[12px] font-medium leading-4 text-body">
              {f.label}{f.required ? <span className="text-danger"> *</span> : <span className="font-normal text-faint"> (optional)</span>}
            </label>
            {f.type === "textarea" ? (
              <textarea {...common} rows={4} maxLength={4000} className={`${inputCls} h-auto py-2`} />
            ) : f.type === "select" ? (
              <select {...common} defaultValue={values[f.id] ?? ""} className={inputCls}>
                <option value="">Choose one</option>
                {options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : f.type === "file" ? (
              <input id={id} name={f.id} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.heic,.doc,.docx" className="text-[13px] text-body file:mr-3 file:h-8 file:rounded-[8px] file:border file:border-input file:bg-panel file:px-3 file:text-[13px] file:font-medium file:text-ink" />
            ) : (
              <input
                {...common}
                type={f.type === "phone" ? "tel" : f.type === "text" ? "text" : f.type}
                maxLength={f.type === "date" ? undefined : 200}
                autoComplete={f.mapTo === "clientName" ? "name" : f.type === "email" ? "email" : f.type === "phone" ? "tel" : "off"}
                className={inputCls}
              />
            )}
            {err && <p id={`${id}-error`} role="alert" className="text-[12px] text-danger">{err}</p>}
          </div>
        );
      })}
    </div>
  );
}
