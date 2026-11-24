import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicForm } from "@/lib/forms";
import { referralLabels } from "@/lib/referral-sources";
import PublicFormFields from "@/components/PublicFormFields";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Masai & Masai LLP · Intake", robots: { index: false, follow: false } };

// Public intake form (F064): no sign-in. Only this form's title, intro and fields are shown.
export default async function PublicFormPage({ params }: { params: Promise<{ token: string }> }) {
  const form = getPublicForm((await params).token);
  if (!form) notFound();
  const referral = referralLabels();
  return (
    <main className="min-h-screen bg-ground px-4 py-12">
      <div className="mx-auto flex max-w-[640px] flex-col gap-6 rounded-[12px] border border-line bg-panel p-8">
        <header className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-ink">Masai &amp; Masai LLP</span>
          <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">{form.title}</h1>
          {form.intro && <p className="text-[14px] leading-[21px] text-body">{form.intro}</p>}
        </header>
        <PublicFormFields fields={form.fieldList} referralOptions={referral} />
      </div>
    </main>
  );
}
