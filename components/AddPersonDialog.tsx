"use client";

import { useActionState, useEffect, useRef } from "react";
import type { PersonFormState } from "@/app/people/actions";
import { PERSON_ROLES, PERSON_ROLE_KEYS } from "@/lib/domain";
import { Field, Input, Select, btnPrimary, btnSecondary } from "./ui";

type Action = (prev: PersonFormState, fd: FormData) => Promise<PersonFormState>;

// "Add person" on-page dialog (F015). Role list = the six roles (F016).
export default function AddPersonDialog({ action }: { action: Action }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState<PersonFormState, FormData>(action, {});
  const e = state.errors ?? {};
  const v = state.values ?? {};

  useEffect(() => {
    if (state.ok) ref.current?.close();
  }, [state.ok]);

  return (
    <>
      <button type="button" className={btnSecondary} onClick={() => ref.current?.showModal()}>+ Add person</button>
      <dialog
        ref={ref}
        aria-labelledby="add-person-title"
        className="m-auto w-[480px] max-w-[calc(100vw-32px)] rounded-[12px] border border-line bg-panel p-0 text-ink shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D] backdrop:bg-ink/20"
      >
        <form key={`${state.attempt ?? 0}-${state.ok ?? 0}`} action={formAction} noValidate className="flex flex-col gap-4 p-[18px]">
          <h2 id="add-person-title" className="text-[14px] font-semibold leading-[18px]">Add person</h2>
          {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}

          <Field label="Name" htmlFor="person-name" error={e.name}>
            <Input id="person-name" name="name" defaultValue={v.name} error={e.name} autoComplete="off" />
          </Field>
          <Field label="Role" htmlFor="person-role" error={e.role}>
            <Select id="person-role" name="role" defaultValue={v.role ?? ""} error={e.role}>
              <option value="" disabled>Choose a role</option>
              {PERSON_ROLE_KEYS.map((k) => <option key={k} value={k}>{PERSON_ROLES[k]}</option>)}
            </Select>
          </Field>
          <Field label="Organization" htmlFor="person-org" error={e.organization} hint="Optional · firm, insurer or company">
            <Input id="person-org" name="organization" defaultValue={v.organization} error={e.organization} autoComplete="off" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Email" htmlFor="person-email" error={e.email}>
              <Input id="person-email" name="email" type="email" defaultValue={v.email} error={e.email} autoComplete="off" />
            </Field>
            <Field label="Phone" htmlFor="person-phone" error={e.phone}>
              <Input id="person-phone" name="phone" type="tel" defaultValue={v.phone} error={e.phone} autoComplete="off" />
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Adding…" : "Add person"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
