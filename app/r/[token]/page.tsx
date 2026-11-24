import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PublicIntakeForm from "@/components/PublicIntakeForm";
import { submitRequest } from "@/lib/actions/intake";
import { saveRequestDraft } from "@/lib/actions/request-drafts";
import { getCurrentUser } from "@/lib/current-user";
import { getPublicRequest, markOpened } from "@/lib/form-requests";
import { referralLabels } from "@/lib/referral-sources";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Masai & Masai LLP · Form", robots: { index: false, follow: false } };

// A form request link (F067): same public layout as the intake form; answers go to the requesting matter.
export default async function RequestFormPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = getPublicRequest(token);
  if (!found) notFound();
  const { form, request } = found;
  // F069: a client's first visit marks the request Opened; a signed-in staff member previewing it doesn't.
  if (request.status === "sent" && !request.submissionId && !(await getCurrentUser())) markOpened(request.id);
  const draft = request.draft ? (JSON.parse(request.draft) as Record<string, string>) : undefined;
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
          {request.submissionId ? (
            <div role="status" className="flex flex-col gap-2 px-6 py-10 text-center sm:px-8">
              <h2 className="text-[18px] font-semibold leading-6 text-ink">These answers were already sent.</h2>
              <p className="text-[14px] leading-[21px] text-body">Thank you. If something changed, reply to the firm directly.</p>
            </div>
          ) : (
            <PublicIntakeForm action={submitRequest.bind(null, token)} fields={form.fieldList} referralOptions={referralLabels()} autosave={saveRequestDraft.bind(null, token)} initialValues={draft} />
          )}
        </div>
      </div>
    </main>
  );
}
