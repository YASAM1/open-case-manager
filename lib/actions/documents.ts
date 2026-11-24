"use server";

import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { DOCUMENT_TYPES, TYPE_MESSAGE, checkFileBasics, extOf, formatBytes, type DocumentExt } from "@/lib/document-rules";

export type UploadState = { ok?: boolean; error?: string; attempt?: number };

// The file's first bytes must match its extension, so a renamed .exe is still rejected.
function contentMatches(ext: DocumentExt, buf: Buffer): boolean {
  switch (ext) {
    case "pdf": return buf.subarray(0, 5).toString("latin1") === "%PDF-";
    case "png": return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "jpg": return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case "docx": return buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) && buf.includes("word/document.xml");
  }
}

// F047: upload a document to a matter (PDF, DOCX, PNG, JPG; max 10 MB). Signed-in staff; not on archived matters.
export async function uploadDocument(matterId: string, _prev: UploadState, fd: FormData): Promise<UploadState> {
  const me = await requireUser();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload.", attempt: Date.now() };
  const basic = checkFileBasics(file.name, file.size);
  if (basic) return { error: basic, attempt: Date.now() };
  const ext = extOf(file.name)!;
  const buf = Buffer.from(await file.arrayBuffer());
  if (!contentMatches(ext, buf)) return { error: `${TYPE_MESSAGE} This file's contents don't match its .${ext} name.`, attempt: Date.now() };

  const m = db.select({ number: schema.matter.number, archivedAt: schema.matter.archivedAt }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m) return { error: "This matter no longer exists.", attempt: Date.now() };
  if (m.archivedAt) return { error: "This matter is archived, so documents can't be added.", attempt: Date.now() };

  const documentId = crypto.randomUUID();
  const versionId = crypto.randomUUID();
  const fileName = path.basename(file.name).replace(/[\u0000-\u001f]/g, "").slice(0, 160) || `document.${ext}`;
  // Stored under a random name; the original name is only kept in the database.
  const rel = path.join("documents", documentId, `${randomBytes(12).toString("hex")}.${ext}`);
  await mkdir(path.join(process.cwd(), "uploads", "documents", documentId), { recursive: true });
  await writeFile(path.join(process.cwd(), "uploads", rel), buf);

  db.transaction((tx) => {
    tx.insert(schema.document).values({ id: documentId, matterId, title: fileName, createdById: me.id }).run();
    tx.insert(schema.documentVersion).values({
      id: versionId, documentId, version: 1, fileName, mimeType: DOCUMENT_TYPES[ext].mime, sizeBytes: buf.length, storedPath: rel, uploadedById: me.id,
    }).run();
    audit(tx, me, "create", "document", documentId, `Uploaded document "${fileName}" (${DOCUMENT_TYPES[ext].label}, ${formatBytes(buf.length)}) to ${m.number}`);
  });
  revalidatePath(`/matters/${matterId}`);
  return { ok: true, attempt: Date.now() };
}
