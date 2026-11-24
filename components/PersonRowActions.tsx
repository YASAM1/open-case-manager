"use client";

import { useActionState, useEffect, useRef } from "react";
import { removeMatterPerson, updateMatterPerson, type PersonFormState } from "@/app/people/actions";
import type { PersonValues } from "@/lib/validation";
import { PersonFields, RoleSelect, dialogCls } from "./AddPersonDialog";
import ConfirmDialog from "./ConfirmDialog";
import { Field, Input, btnPrimary, btnSecondary } from "./ui";

const linkBtn = "text-[12px] font-medium leading-4 text-muted hover:text-ink";

// Edit (shared contact details + this link's role) and Remove (this matter only) for one People row.
export default function PersonRowActions({
  linkId, matterLabel, person,
}: { linkId: string; matterLabel: string; person: Record<keyof PersonValues, string> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState<PersonFormState, FormData>(updateMatterPerson.bind(null, linkId), {});
  const e = state.errors ?? {};
  const v = { ...person, ...(state.values ?? {}) };
  const prefix = `edit-${linkId.slice(0, 8)}`;

  useEffect(() => {
    if (state.ok) ref.current?.close();
  }, [state.ok]);

  return (
    <div className="flex w-[110px] shrink-0 items-center justify-end gap-3">
      <button type="button" className={linkBtn} onClick={() => ref.current?.showModal()} aria-label={`Edit ${person.name}`}>
        Edit
      </button>
      <ConfirmDialog
        trigger="Remove"
        triggerClassName={linkBtn}
        title={`Remove ${person.name} from this matter?`}
        body={<>They stay on file and on any other matters. Only their link to <strong className="font-medium text-ink">{matterLabel}</strong> is removed.</>}
        confirmLabel="Remove"
        onConfirm={() => removeMatterPerson(linkId)}
      />

      <dialog ref={ref} aria-labelledby={`${prefix}-title`} className={dialogCls}>
        <form key={`${state.attempt ?? 0}-${state.ok ?? 0}`} action={formAction} noValidate className="flex flex-col gap-4 p-[18px] text-left">
          <h2 id={`${prefix}-title`} className="text-[14px] font-semibold leading-[18px]">Edit {person.name}</h2>
          <p className="text-[12px] leading-4 text-muted">Contact details are shared: changes show on every matter this person is on.</p>
          {e.form && <p role="alert" className="text-[12px] text-danger">{e.form}</p>}
          <Field label="Name" htmlFor={`${prefix}-name`} error={e.name}>
            <Input id={`${prefix}-name`} name="name" defaultValue={v.name} error={e.name} autoComplete="off" />
          </Field>
          <RoleSelect id={`${prefix}-role`} value={v.role} error={e.role} />
          <PersonFields prefix={prefix} v={v} e={e} />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
