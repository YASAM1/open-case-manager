import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/current-user";
import { buildExportZip } from "@/lib/export";

export const runtime = "nodejs";

// POST /settings/data/export — admin-only firm export (F101). Same-origin form posts only; every export is audit-logged.
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (me.role !== "admin") return NextResponse.json({ error: "Only admins can export firm records." }, { status: 403 });

  const { zip, fileName, counts } = buildExportZip();
  audit(db, me, "export", "firm", "all", `Exported all firm records (${Object.entries(counts).map(([k, n]) => `${n} ${k.replace(/_/g, " ")}`).join(", ")}) as CSV + JSON`);

  return new NextResponse(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(zip.length),
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
