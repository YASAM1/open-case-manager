import DraftActions from "@/components/DraftActions";
import DraftCard from "@/components/DraftCard";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { SectionTitle } from "@/components/ui";
import { listDrafts } from "@/lib/ai/drafts";
import { requireUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";

// AI review queue (F030). Nothing AI-written is used until a human approves it.
export default async function ReviewPage() {
  await requireUser();
  const waiting = listDrafts(["needs_review", "drafting"]);
  const recent = listDrafts(["approved", "rejected", "skipped", "failed"]).slice(0, 10);

  return (
    <Panel title="AI review">
      <Content>
        <PageHeader title="AI review" subtitle={`${waiting.length} waiting · drafts need your approval · nothing is sent`} />
        <section aria-label="Waiting for review" className="flex flex-col gap-8">
          {waiting.length === 0 ? <p className="text-[13px] text-faint">Nothing waiting for review.</p> : waiting.map((d) => (
            <DraftCard
              key={d.id}
              d={d}
              footer={d.status === "needs_review" ? <DraftActions draftId={d.id} content={d.parsed} inputsCount={d.inputsList.length} /> : undefined}
            />
          ))}
        </section>
        {recent.length > 0 && (
          <section aria-label="Recently decided" className="flex flex-col gap-6">
            <SectionTitle>Recently decided</SectionTitle>
            {recent.map((d) => <DraftCard key={d.id} d={d} />)}
          </section>
        )}
      </Content>
    </Panel>
  );
}
