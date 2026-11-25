"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/current-user";
import { importLegacy, MAX_LEGACY_BYTES, parseLegacy, type ImportResult } from "@/lib/legacy-import";

// Legacy tracker import (F130). Admins only; the import re-checks everything the preview showed.
export async function previewLegacyCsv(text: string) {
  await requireUser(["admin"]);
  const t = z.string().max(MAX_LEGACY_BYTES, "That file is larger than 200 KB.").safeParse(text);
  if (!t.success) return { rows: [], error: t.error.issues[0].message, columns: [] };
  return parseLegacy(t.data);
}

const importSchema = z.object({
  text: z.string().min(1).max(MAX_LEGACY_BYTES),
  fileName: z.string().trim().min(1).max(200),
  skip: z.array(z.number().int().positive()).max(500),
  approve: z.array(z.number().int().positive()).max(500),
});

export async function importLegacyCsv(text: string, fileName: string, skip: number[], approve: number[]): Promise<ImportResult> {
  const me = await requireUser(["admin"]);
  const v = importSchema.safeParse({ text, fileName, skip, approve });
  if (!v.success) return { ok: false, error: "That upload couldn't be read. Upload the file again." };
  const r = importLegacy(me, v.data.text, v.data.fileName, v.data.skip, v.data.approve);
  if (r.ok) for (const p of ["/matters", "/leads", "/board", "/admin/import", "/settings/audit", "/dashboard"]) revalidatePath(p);
  return r;
}
