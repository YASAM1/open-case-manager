import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import LetterEditor from "@/components/LetterEditor";
import { PageHeader, Content, Panel } from "@/components/Panel";
import { btnSecondary } from "@/components/ui";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/current-user";
import { loadDemandLetter } from "@/lib/demand-letter/load";
import { draftBannerMarkdown } from "@/lib/demand-letter/markdown";

export const dynamic = "force-dynamic";

// Letter preview and editor: the demand letter rendered from Markdown inside the app, editable, with the same downloads.
export default async function LetterPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  const loaded = loadDemandLetter(id);
  if (!loaded) notFound();
  const d = db.select({ matterId: schema.aiDraft.matterId, status: schema.aiDraft.status, editedAt: schema.aiDraft.letterEditedAt, editedById: schema.aiDraft.letterEditedById })
    .from(schema.aiDraft).where(eq(schema.aiDraft.id, id)).get()!;
  const m = db.select({ number: schema.matter.number, name: schema.matter.name }).from(schema.matter).where(eq(schema.matter.id, d.matterId)).get()!;
  const editor = d.editedById ? db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, d.editedById)).get() : null;
  const blanks = (loaded.markdown.match(/`\[[^\]]+\]`/g) ?? []).length;
  const approved = d.status === "approved";
  const editable = d.status === "needs_review" || approved;
  const canEdit = editable && !(approved && me.role === "paralegal");
  const dl = (f: string, label: string) => <a href={`/api/drafts/${id}/letter?format=${f}`} className={btnSecondary}>{label}</a>;

  return (
    <Panel
      title={<><Link href="/review" className="font-normal text-muted hover:text-ink">AI review</Link><span className="font-normal text-muted">  /  </span>Demand letter · {m.number}</>}
      actions={<div className="flex gap-2">{dl("pdf", "PDF")}{dl("docx", "Word")}{dl("md", "Markdown")}</div>}
    >
      <Content>
        <PageHeader
          title="Demand letter"
          subtitle={<>
            <Link href={`/matters/${d.matterId}`} className="hover:underline">{m.number} · {m.name}</Link>
            {" · "}{approved ? "approved draft" : "draft needs attorney review"}
            {loaded.edited && d.editedAt && <>{" · "}edited by {editor?.name ?? "staff"} on {d.editedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</>}
            {" · "}<span className={blanks ? "text-warn" : ""}>{blanks} {blanks === 1 ? "blank" : "blanks"} to fill</span>
          </>}
        />
        <LetterEditor
          key={`${loaded.edited}-${d.editedAt?.getTime() ?? 0}`}
          draftId={id}
          markdown={loaded.markdown}
          banner={draftBannerMarkdown(loaded.letter.draftBanner)}
          canEdit={canEdit}
          edited={loaded.edited}
          lockedReason={!editable ? undefined : approved && !canEdit ? "Approved · only an attorney or admin can change it." : undefined}
        />
      </Content>
    </Panel>
  );
}
