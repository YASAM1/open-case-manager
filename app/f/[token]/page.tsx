import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PublicFormFields from "@/components/PublicFormFields";
import { getPublicForm } from "@/lib/forms";
import { referralLabels } from "@/lib/referral-sources";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Masai & Masai LLP · Intake", robots: { index: false, follow: false } };

// Public intake form (F064/F065). v2 has no intake screen, so this extends the v2 tokens:
// ground background, white 12px card, firm mark from the sidebar, 24/600 title, v2 inputs, one evergreen action.
export default async function PublicFormPage({ params }: { params: Promise<{ token: string }> }) {
  const form = getPublicForm((await params).token);
  if (!form) notFound();
  return (
    <main className="min-h-screen bg-ground px-4 py-10 sm:py-14">
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
        <div className="flex items-center gap-2 px-1">
          <div className="flex size-[22px] shrink-0 items-center justify-center rounded-[6px] bg-ink">
            <span className="font-serif text-[13px] font-semibold leading-4 text-ground">M</span>
          </div>
          <span className="text-[14px] font-semibold leading-[18px] text-ink">Masai &amp; Masai LLP</span>
        </div>

        <div className="flex flex-col overflow-clip rounded-[12px] border border-line bg-panel">
          <header className="flex flex-col gap-2 border-b border-line px-6 pb-6 pt-7 sm:px-8">
            <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">{form.title}</h1>
            {form.intro && <p className="text-[14px] leading-[21px] text-body">{form.intro}</p>}
            <p className="mt-2 self-start rounded-[8px] bg-note px-3 py-2 text-[12px] leading-4 text-warn">Demo form · please don&apos;t enter real personal information.</p>
          </header>
          <div className="px-6 py-7 sm:px-8">
            <PublicFormFields fields={form.fieldList} referralOptions={referralLabels()} />
          </div>
          <footer className="flex flex-col-reverse gap-3 border-t border-line bg-card-soft px-6 py-4 sm:flex-row sm:items-center sm:px-8">
            <p className="grow text-[12px] leading-4 text-muted">Your answers go only to the firm. Sending this form doesn&apos;t make us your lawyers.</p>
            <button type="button" disabled className="inline-flex h-9 items-center justify-center rounded-[8px] bg-primary px-4 text-[14px] font-semibold text-white disabled:opacity-60">Submit</button>
          </footer>
        </div>
        <p className="px-1 text-[12px] leading-4 text-faint">Fields marked * are required.</p>
      </div>
    </main>
  );
}
