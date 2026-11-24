"use client";

import { useRef, useState, useTransition } from "react";
import type { GenerateResult } from "@/lib/actions/documents";
import { dialogCls } from "./AddPersonDialog";
import { btnSecondary } from "./ui";

// F075: Generate → choose a template; the filled draft is saved to Documents.
export default function GenerateDocumentDialog({ generate, templates }: { generate: (template: string) => Promise<GenerateResult>; templates: { key: string; label: string; hint: string }[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" className={btnSecondary} onClick={() => { setError(null); ref.current?.showModal(); }}>Generate</button>
      <dialog ref={ref} aria-labelledby="generate-title" className={dialogCls}>
        <div className="flex flex-col gap-4 p-[18px]">
          <div className="flex flex-col gap-1">
            <h2 id="generate-title" className="text-[14px] font-semibold leading-[18px]">Generate a document</h2>
            <p className="text-[12px] leading-4 text-muted">Fills the template with this matter&apos;s details and saves a Word draft to Documents. Missing details are highlighted for you to fill.</p>
          </div>
          {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
          <ul className="flex flex-col gap-2">
            {templates.map((t) => (
              <li key={t.key}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => start(async () => { const r = await generate(t.key); if (!r.ok) setError(r.error); else ref.current?.close(); })}
                  className="flex w-full flex-col items-start gap-[2px] rounded-[10px] border border-line bg-card-soft px-[14px] py-3 text-left hover:border-primary disabled:opacity-60"
                >
                  <span className="text-[14px] font-medium text-ink">{pending ? "Generating…" : t.label}</span>
                  <span className="text-[12px] text-muted">{t.hint}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="flex justify-end"><button type="button" className={btnSecondary} onClick={() => ref.current?.close()}>Cancel</button></div>
        </div>
      </dialog>
    </>
  );
}
