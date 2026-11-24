"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { IntakeState } from "@/lib/actions/intake";
import type { FormField } from "@/lib/form-fields";
import PublicFormFields from "./PublicFormFields";

type Action = (prev: IntakeState, fd: FormData) => Promise<IntakeState>;

// F066: the public form with server-side validation and a thank-you state.
export default function PublicIntakeForm({ action, fields, referralOptions, autosave, initialValues }: {
  action: Action; fields: FormField[]; referralOptions: string[];
  autosave?: (values: Record<string, string>) => Promise<{ ok: boolean }>; // F069: request links only
  initialValues?: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState<IntakeState, FormData>(action, {});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">("idle");
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  // Autosave 1.5 s after the last keystroke (text fields only; files are never autosaved).
  const onInput = (e: React.FormEvent<HTMLFormElement>) => {
    if (!autosave) return;
    const form = e.currentTarget;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const fd = new FormData(form);
      const values: Record<string, string> = {};
      for (const f of fields) if (f.type !== "file") values[f.id] = String(fd.get(f.id) ?? "");
      setSaved("saving");
      const r = await autosave(values).catch(() => ({ ok: false }));
      setSaved(r.ok ? "saved" : "idle");
    }, 1500);
  };
  if (state.ok) {
    return (
      <div role="status" className="flex flex-col gap-2 px-6 py-10 text-center sm:px-8">
        <h2 className="text-[18px] font-semibold leading-6 text-ink">Thank you. We received your answers.</h2>
        <p className="text-[14px] leading-[21px] text-body">Someone from the firm will review them and reach out within one business day.</p>
      </div>
    );
  }
  const errorCount = Object.keys(state.errors ?? {}).length;
  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate onInput={onInput}>
      {/* Honeypot (F071): hidden from people and screen readers; bots tend to fill it. */}
      <div aria-hidden className="absolute left-[-10000px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="company_website">Company website</label>
        <input id="company_website" name="company_website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>
      <div className="flex flex-col gap-4 px-6 py-7 sm:px-8">
        {errorCount > 0 && (
          <p role="alert" className="rounded-[8px] bg-danger-soft px-3 py-2 text-[13px] text-danger">
            {state.errors?.form ?? `Please fix ${errorCount === 1 ? "the field" : `${errorCount} fields`} below.`}
          </p>
        )}
        <PublicFormFields fields={fields} referralOptions={referralOptions} errors={state.errors} values={state.values ?? initialValues} />
        <p className="flex justify-between text-[12px] leading-4 text-faint">
          <span>Fields marked * are required.</span>
          {autosave && <span aria-live="polite" data-autosave={saved}>{saved === "saving" ? "Saving…" : saved === "saved" ? "Saved. You can come back to this link later." : ""}</span>}
        </p>
      </div>
      <footer className="flex flex-col-reverse gap-3 border-t border-line bg-card-soft px-6 py-4 sm:flex-row sm:items-center sm:px-8">
        <p className="grow text-[12px] leading-4 text-muted">Your answers go only to the firm. Sending this form doesn&apos;t make us your lawyers.</p>
        <button type="submit" disabled={pending} className="inline-flex h-9 items-center justify-center rounded-[8px] bg-primary px-4 text-[14px] font-semibold text-white hover:bg-primary/90 disabled:opacity-60">
          {pending ? "Sending…" : "Submit"}
        </button>
      </footer>
    </form>
  );
}
