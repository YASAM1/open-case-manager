"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { FormBuilderState } from "@/lib/actions/forms";
import { FIELD_TYPES, MAP_TARGETS, MAX_FIELDS, type FieldType, type FormField, type MapTarget } from "@/lib/form-fields";
import { btnPrimary, btnSecondary, inputCls } from "./ui";

type Action = (prev: FormBuilderState, fd: FormData) => Promise<FormBuilderState>;

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");

// F062: build an intake form — title, intro and an ordered list of typed fields.
export default function FormBuilder({ action, initial }: { action: Action; initial?: { title: string; intro: string; caseType: "pi" | "family"; fields: FormField[] } }) {
  const [state, formAction, pending] = useActionState<FormBuilderState, FormData>(action, {});
  const [title, setTitle] = useState(initial?.title ?? "");
  const [intro, setIntro] = useState(initial?.intro ?? "");
  const [fields, setFields] = useState<FormField[]>(initial?.fields ?? []);

  const update = (id: string, patch: Partial<FormField>) => setFields((f) => f.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) => setFields((f) => {
    const j = i + d;
    if (j < 0 || j >= f.length) return f;
    const next = [...f];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  const add = (type: FieldType) => setFields((f) => [...f, { id: newId(), type, label: "", required: false, ...(type === "select" ? { options: [] } : {}) }]);

  return (
    <form action={formAction} noValidate className="flex max-w-[760px] flex-col gap-6">
      <input type="hidden" name="fields" value={JSON.stringify(fields)} />
      <div className="flex flex-col gap-[6px]">
        <label htmlFor="form-title" className="text-[12px] font-medium leading-4 text-body">Form title</label>
        <input id="form-title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Personal injury intake" className={inputCls} autoComplete="off" />
      </div>
      <fieldset className="flex flex-col gap-[6px]">
        <legend className="pb-[6px] text-[12px] font-medium leading-4 text-body">Leads from this form are</legend>
        <div className="flex gap-2">
          {([["pi", "Personal Injury"], ["family", "Family Law"]] as const).map(([k, label]) => (
            <label key={k} className="flex h-9 grow cursor-pointer items-center gap-[10px] rounded-[8px] border border-input px-3 text-[14px] text-body has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:font-medium has-[:checked]:text-ink">
              <input type="radio" name="caseType" value={k} defaultChecked={(initial?.caseType ?? "pi") === k} className="accent-primary" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-[6px]">
        <label htmlFor="form-intro" className="text-[12px] font-medium leading-4 text-body">Intro text</label>
        <textarea id="form-intro" name="intro" value={intro} onChange={(e) => setIntro(e.target.value)} rows={3} placeholder="Shown at the top of the form" className={`${inputCls} h-auto py-2`} />
      </div>

      <section aria-label="Fields" className="flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-line pb-2">
          <h2 className="text-[14px] font-semibold leading-[18px] text-ink">Fields</h2>
          <span className="font-mono text-[12px] text-muted">{fields.length} / {MAX_FIELDS}</span>
        </div>
        {fields.length === 0 && <p className="text-[13px] text-faint">No fields yet. Add one below.</p>}
        <ol className="flex flex-col gap-2">
          {fields.map((f, i) => (
            <li key={f.id} data-field-type={f.type} className="flex flex-col gap-3 rounded-[10px] border border-line bg-card-soft px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="w-5 shrink-0 font-mono text-[12px] text-faint">{String(i + 1).padStart(2, "0")}</span>
                <span className="w-[96px] shrink-0 rounded-[5px] border border-line bg-panel px-[6px] py-px text-center text-[11px] leading-[14px] text-muted">{FIELD_TYPES[f.type]}</span>
                <label className="sr-only" htmlFor={`label-${f.id}`}>Label for field {i + 1}</label>
                <input id={`label-${f.id}`} value={f.label} onChange={(e) => update(f.id, { label: e.target.value })} placeholder="Label, e.g. Full name" className={`${inputCls} h-8`} autoComplete="off" />
                <label className="flex shrink-0 items-center gap-[6px] text-[12px] text-body">
                  <input type="checkbox" checked={f.required} onChange={(e) => update(f.id, { required: e.target.checked })} className="accent-primary" />
                  Required
                </label>
                <div className="flex shrink-0 gap-1">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move field ${i + 1} up`} className={`${btnSecondary} h-7 px-2`}>↑</button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === fields.length - 1} aria-label={`Move field ${i + 1} down`} className={`${btnSecondary} h-7 px-2`}>↓</button>
                  <button type="button" onClick={() => setFields((all) => all.filter((x) => x.id !== f.id))} aria-label={`Remove field ${i + 1}`} className={`${btnSecondary} h-7 px-2`}>Remove</button>
                </div>
              </div>
              <div className="flex items-center gap-2 pl-8">
                <label htmlFor={`map-${f.id}`} className="shrink-0 text-[12px] font-medium leading-4 text-body">Maps to</label>
                <div className="w-[280px] shrink-0">
                <select
                  id={`map-${f.id}`}
                  value={f.mapTo ?? ""}
                  onChange={(e) => update(f.id, { mapTo: (e.target.value || null) as MapTarget | null })}
                  className={`${inputCls} h-8 text-[13px]`}
                  data-map-to={f.mapTo ?? ""}
                >
                  <option value="">Not mapped</option>
                  {(Object.keys(MAP_TARGETS) as MapTarget[])
                    .filter((t) => (MAP_TARGETS[t].types as readonly string[]).includes(f.type))
                    .map((t) => {
                      const taken = fields.some((o) => o.id !== f.id && o.mapTo === t);
                      return <option key={t} value={t} disabled={taken}>{MAP_TARGETS[t].label}{taken ? " (already mapped)" : ""}</option>;
                    })}
                </select>
                </div>
                {f.mapTo && <span className="whitespace-nowrap text-[12px] text-primary" data-mapped>✓ Mapped</span>}
              </div>
              {f.type === "select" && f.mapTo === "referralSource" && (
                <p className="pl-8 text-[12px] leading-4 text-muted">Options come from the shared list in Settings → Referral sources.</p>
              )}
              {f.type === "select" && f.mapTo === "contactPreference" && (
                <p className="pl-8 text-[12px] leading-4 text-muted">Options are fixed: Phone call, Text message, Email.</p>
              )}
              {f.type === "select" && f.mapTo !== "referralSource" && f.mapTo !== "contactPreference" && (
                <div className="flex flex-col gap-[6px] pl-8">
                  <label htmlFor={`opts-${f.id}`} className="text-[12px] font-medium leading-4 text-body">Options · one per line</label>
                  <textarea
                    id={`opts-${f.id}`}
                    rows={3}
                    defaultValue={(f.options ?? []).join("\n")}
                    onChange={(e) => update(f.id, { options: e.target.value.split("\n").map((o) => o.trim()).filter(Boolean) })}
                    className={`${inputCls} h-auto py-2 text-[13px]`}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-2" aria-label="Add a field">
          <span className="text-[12px] text-muted">Add field:</span>
          {(Object.keys(FIELD_TYPES) as FieldType[]).map((t) => (
            <button key={t} type="button" onClick={() => add(t)} disabled={fields.length >= MAX_FIELDS} className={`${btnSecondary} h-7 px-[10px] text-[12px]`}>+ {FIELD_TYPES[t]}</button>
          ))}
        </div>
      </section>

      {state.error && <p key={state.attempt} role="alert" className="text-[12px] text-danger">{state.error}</p>}
      <div className="flex items-center gap-2">
        <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Save form"}</button>
        <Link href="/forms" className={btnSecondary}>Cancel</Link>
      </div>
    </form>
  );
}
