"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { PersonFormState } from "@/lib/actions/people";
import { PERSON_ROLES, PERSON_ROLE_KEYS } from "@/lib/domain";
import type { PersonValues } from "@/lib/validation";
import { Field, Input, Select, btnPrimary, btnSecondary } from "./ui";

type Action = (prev: PersonFormState, fd: FormData) => Promise<PersonFormState>;
export type PersonOption = { id: string; label: string };

export const dialogCls =
  "m-auto w-[480px] max-w-[calc(100vw-32px)] rounded-[12px] border border-line bg-panel p-0 text-ink shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D] backdrop:bg-ink/20";

export function RoleSelect({ id, value, error }: { id: string; value?: string; error?: string }) {
  return (
    <Field label="Role" htmlFor={id} error={error}>
      <Select id={id} name="role" defaultValue={value ?? ""} error={error}>
        <option value="" disabled>Choose a role</option>
        {PERSON_ROLE_KEYS.map((k) => <option key={k} value={k}>{PERSON_ROLES[k]}</option>)}
      </Select>
    </Field>
  );
}

// Name / organization / email / phone fields shared by the add and edit dialogs.
export function PersonFields({ prefix, v, e }: { prefix: string; v: Partial<Record<keyof PersonValues, string>>; e: Partial<Record<string, string>> }) {
  return (
    <>
      <Field label="Organization" htmlFor={`${prefix}-org`} error={e.organization} hint="Optional · firm, insurer or company">
        <Input id={`${prefix}-org`} name="organization" defaultValue={v.organization} error={e.organization} autoComplete="off" />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Email" htmlFor={`${prefix}-email`} error={e.email}>
          <Input id={`${prefix}-email`} name="email" type="email" defaultValue={v.email} error={e.email} autoComplete="off" />
        </Field>
        <Field label="Phone" htmlFor={`${prefix}-phone`} error={e.phone}>
          <Input id={`${prefix}-phone`} name="phone" type="tel" defaultValue={v.phone} error={e.phone} autoComplete="off" />
        </Field>
      </div>
    </>
  );
}

// "Add person" on-page dialog: a new person (F015) or someone already on file (F017). Roles per F016.
export default function AddPersonDialog({ action, peopleOnFile }: { action: Action; peopleOnFile: PersonOption[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [state, formAction, pending] = useActionState<PersonFormState, FormData>(action, {});
  const e = state.errors ?? {};
  const v = state.values ?? {};

  useEffect(() => {
    if (state.ok) ref.current?.close();
  }, [state.ok]);

  const tab = (m: "new" | "existing", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === m}
      onClick={() => setMode(m)}
      className={`flex h-7 items-center rounded-[6px] px-3 text-[13px] leading-4 ${mode === m ? "bg-ground font-medium text-ink" : "text-muted"}`}
    >
      {label}
    </button>
  );

  return (
    <>
      <button type="button" className={btnSecondary} onClick={() => ref.current?.showModal()}>+ Add person</button>
      <dialog ref={ref} aria-labelledby="add-person-title" className={dialogCls}>
        <form key={`${state.attempt ?? 0}-${state.ok ?? 0}`} action={formAction} noValidate className="flex flex-col gap-4 p-[18px]">
          <h2 id="add-person-title" className="text-[14px] font-semibold leading-[18px]">Add person</h2>
          {/* Paper v2 segmented tabs: 1px #E7E6E3 border, 9px radius, 3px padding, #F3F3F1 selected. */}
          <div role="tablist" className="flex self-start gap-[2px] rounded-[9px] border border-line bg-panel p-[3px]">
            {tab("new", "New person")}
            {tab("existing", "Someone already on file")}
          </div>
          <input type="hidden" name="mode" value={mode} />
          {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}

          {mode === "existing" ? (
            <>
              <Field label="Person" htmlFor="person-existing" error={e.name}>
                <Select id="person-existing" name="existingContactId" defaultValue="" error={e.name}>
                  <option value="" disabled>Choose someone on file</option>
                  {peopleOnFile.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </Select>
              </Field>
              <RoleSelect id="person-role" value={v.role} error={e.role} />
            </>
          ) : (
            <>
              <Field label="Name" htmlFor="person-name" error={e.name}>
                <Input id="person-name" name="name" defaultValue={v.name} error={e.name} autoComplete="off" />
              </Field>
              <RoleSelect id="person-role" value={v.role} error={e.role} />
              <PersonFields prefix="person" v={v} e={e} />
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Adding…" : "Add person"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
