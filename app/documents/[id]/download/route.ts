import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/current-user";

export const runtime = "nodejs";
const UPLOADS = path.join(process.cwd(), "uploads");

// GET /documents/<documentId>/download[?v=<n>] — the current version, or version n (F048, F049).
// Sign-in required (the proxy redirects first; this checks the real session too). Every download is audit-logged.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) {
    const signIn = new URL("/sign-in", req.url);
    signIn.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(signIn);
  }
  const { id } = await params;
  const doc = db.select().from(schema.document).where(eq(schema.document.id, id)).get();
  // ?v=<n> downloads a specific earlier version (F049); otherwise the current (latest) version.
  const wanted = Number(req.nextUrl.searchParams.get("v"));
  const v = doc && (Number.isInteger(wanted) && wanted > 0
    ? db.select().from(schema.documentVersion).where(and(eq(schema.documentVersion.documentId, doc.id), eq(schema.documentVersion.version, wanted))).get()
    : db.select().from(schema.documentVersion).where(eq(schema.documentVersion.documentId, doc.id)).orderBy(desc(schema.documentVersion.version)).get());
  if (!doc || !v) return NextResponse.json({ error: "Document not found." }, { status: 404 });

  // Never read outside uploads/, whatever the database says.
  const file = path.resolve(UPLOADS, v.storedPath);
  if (!file.startsWith(UPLOADS + path.sep)) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  let body: Buffer;
  try { body = await readFile(file); } catch { return NextResponse.json({ error: "The file is missing from storage." }, { status: 410 }); }

  const m = db.select({ number: schema.matter.number }).from(schema.matter).where(eq(schema.matter.id, doc.matterId)).get();
  audit(db, me, "download", "document", doc.id, `Downloaded "${v.fileName}" (v${v.version}) from ${m?.number ?? "matter"}`);

  const ascii = v.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": v.mimeType,
      "Content-Length": String(body.length),
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(v.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
