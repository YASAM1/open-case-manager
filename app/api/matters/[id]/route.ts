import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/current-user";

// Permanent delete (F021). Admins only, archived matters only. Everyone else gets 403.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // Same-origin requests only (cookie auth; blocks cross-site forgery).
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Cross-site request refused." }, { status: 403 });
  }

  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (me.role !== "admin") return NextResponse.json({ error: "Only admins can permanently delete matters." }, { status: 403 });

  const { id } = await params;
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, id)).get();
  if (!m) return NextResponse.json({ error: "Matter not found." }, { status: 404 });
  if (!m.archivedAt) {
    return NextResponse.json({ error: "Archive the matter first. Only archived matters can be permanently deleted." }, { status: 409 });
  }

  db.transaction((tx) => {
    // Clients, related-people links and key dates cascade with the matter; contacts stay on file.
    tx.delete(schema.matter).where(eq(schema.matter.id, id)).run();
    audit(tx, me, "delete", "matter", id, `Permanently deleted ${m.number} · ${m.name}`);
  });
  return NextResponse.json({ ok: true });
}
