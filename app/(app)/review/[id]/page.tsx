import { eq } from "drizzle-orm";
import { Poppins } from "next/font/google";
import Link from "next/link";
import { notFound } from "next/navigation";
import LetterMarkdown from "@/components/LetterMarkdown";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { btnSecondary } from "@/components/ui";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/current-user";
import { renderDemandMarkdown } from "@/lib/demand-letter/markdown";
import { buildDemandLetter } from "@/lib/demand-letter/model";

export const dynamic = "force-dynamic";
// Same typeface as the PDF/Word letters (and the firm's reference letter).
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "600", "700"], style: ["normal", "italic"] });

// Letter preview: the demand draft rendered from Markdown inside the app, with the same downloads.
export default async function LetterPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const letter = buildDemandLetter(id);
  if (!letter) notFound();
  const d = db.select({ matterId: schema.aiDraft.matterId, status: schema.aiDraft.status }).from(schema.aiDraft).where(eq(schema.aiDraft.id, id)).get()!;
  const m = db.select({ number: schema.matter.number, name: schema.matter.name }).from(schema.matter).where(eq(schema.matter.id, d.matterId)).get()!;
  const markdown = renderDemandMarkdown(letter);
  const blanks = (markdown.match(/`\[[^\]]+\]`/g) ?? []).length;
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
            {" · "}{d.status === "approved" ? "approved draft" : "draft needs attorney review"}{" · "}
            <span className={blanks ? "text-warn" : ""}>{blanks} {blanks === 1 ? "blank" : "blanks"} to fill</span>
          </>}
        />
        <article aria-label="Letter preview" data-letter-preview className={`${poppins.className} mx-auto w-full max-w-[816px] rounded-[4px] border border-line bg-panel px-[72px] pb-16 pt-14 shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D] [&_hr+p]:text-center [&_hr+p]:text-[12px] [&_hr+p]:leading-5 [&_hr+p]:text-muted`}>
          <LetterMarkdown markdown={markdown} />
        </article>
      </Content>
    </Panel>
  );
}
