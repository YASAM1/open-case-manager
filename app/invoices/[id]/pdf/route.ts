import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/current-user";
import { renderInvoicePdf } from "@/lib/invoice-pdf";
import { getInvoice } from "@/lib/invoices";

export const runtime = "nodejs";

// GET /invoices/<id>/pdf — inline preview; ?download=1 saves it (audit-logged). Attorneys and admins only.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.redirect(new URL(`/sign-in?next=${encodeURIComponent(req.nextUrl.pathname)}`, req.url));
  if (me.role === "paralegal") return NextResponse.json({ error: "Invoices are visible to attorneys and admins." }, { status: 403 });
  const { id } = await params;
  const v = getInvoice(id);
  if (!v) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  const download = req.nextUrl.searchParams.get("download") === "1";
  const pdf = await renderInvoicePdf(v);
  if (download) audit(db, me, "download", "invoice", id, `Downloaded invoice ${v.invoice.number} (${v.invoice.status}) as PDF`);
  const ascii = v.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${ascii}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
