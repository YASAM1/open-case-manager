import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { renderLetterDocx } from "@/lib/demand-letter/docx";
import { loadLetter } from "@/lib/demand-letter/load";
import { renderLetterMarkdown } from "@/lib/demand-letter/markdown";
import { renderLetterPdf } from "@/lib/demand-letter/pdf";

export const runtime = "nodejs";

// GET /api/drafts/<id>/letter?format=pdf|docx|md — the AI demand draft as a formatted letter.
// Signed-in staff only; every download is audit-logged (CLAUDE.md).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  const requested = req.nextUrl.searchParams.get("format");
  const format = requested === "docx" ? "docx" : requested === "md" ? "md" : "pdf";
  const loaded = loadLetter(id);
  if (!loaded) return NextResponse.json({ error: "This draft can't be exported as a letter." }, { status: 404 });

  const { meta, doc, edited } = loaded;
  const body = format === "pdf" ? await renderLetterPdf(meta, doc) : format === "docx" ? await renderLetterDocx(meta, doc) : Buffer.from(renderLetterMarkdown(meta, doc), "utf8");
  const d = db.select({ matterId: schema.aiDraft.matterId, title: schema.aiDraft.title }).from(schema.aiDraft).where(eq(schema.aiDraft.id, id)).get()!;
  audit(db, me, "download", "matter", d.matterId, `Downloaded “${d.title}” as a ${format.toUpperCase()} letter (${meta.draftBanner ? "unapproved draft" : "approved"}${edited ? ", edited" : ""})`);

  const filename = `${meta.fileBase}.${format}`;
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : format === "md" ? "text/markdown; charset=utf-8" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^\w .()-]/g, "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
