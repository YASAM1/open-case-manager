"use server";

import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { DOC_TEMPLATES, renderEngagementLetter, type DocTemplate } from "@/lib/doc-templates";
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

type Upload = { ext: DocumentExt; buf: Buffer; fileName: string };

// Shared checks for every upload: present, allowed name, 10 MB, and contents that match the name.
async function readUpload(fd: FormData): Promise<Upload | { error: string }> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload." };
  const basic = checkFileBasics(file.name, file.size);
  if (basic) return { error: basic };
  const ext = extOf(file.name)!;
  const buf = Buffer.from(await file.arrayBuffer());
  if (!contentMatches(ext, buf)) return { error: `${TYPE_MESSAGE} This file's contents don't match its .${ext} name.` };
  const fileName = path.basename(file.name).replace(/[\u0000-\u001f]/g, "").slice(0, 160) || `document.${ext}`;
  return { ext, buf, fileName };
}

// Stored under a random name; the original name is only kept in the database.
async function store(documentId: string, u: Upload): Promise<string> {
  const rel = path.join("documents", documentId, `${randomBytes(12).toString("hex")}.${u.ext}`);
  await mkdir(path.join(process.cwd(), "uploads", "documents", documentId), { recursive: true });
  await writeFile(path.join(process.cwd(), "uploads", rel), u.buf);
  return rel;
}

// F047: upload a document to a matter (PDF, DOCX, PNG, JPG; max 10 MB). Signed-in staff; not on archived matters.
export async function uploadDocument(matterId: string, _prev: UploadState, fd: FormData): Promise<UploadState> {
  const me = await requireUser();
  const u = await readUpload(fd);
  if ("error" in u) return { error: u.error, attempt: Date.now() };

  const m = db.select({ number: schema.matter.number, archivedAt: schema.matter.archivedAt }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m) return { error: "This matter no longer exists.", attempt: Date.now() };
  if (m.archivedAt) return { error: "This matter is archived, so documents can't be added.", attempt: Date.now() };

  const documentId = crypto.randomUUID();
  const rel = await store(documentId, u);
  db.transaction((tx) => {
    tx.insert(schema.document).values({ id: documentId, matterId, title: u.fileName, createdById: me.id }).run();
    tx.insert(schema.documentVersion).values({
      id: crypto.randomUUID(), documentId, version: 1, fileName: u.fileName, mimeType: DOCUMENT_TYPES[u.ext].mime, sizeBytes: u.buf.length, storedPath: rel, uploadedById: me.id,
    }).run();
    audit(tx, me, "create", "document", documentId, `Uploaded document "${u.fileName}" (${DOCUMENT_TYPES[u.ext].label}, ${formatBytes(u.buf.length)}) to ${m.number}`);
  });
  revalidatePath(`/matters/${matterId}`);
  return { ok: true, attempt: Date.now() };
}

// F049: add a new version. Earlier versions (rows and files) are kept and stay downloadable.
export async function uploadNewVersion(documentId: string, _prev: UploadState, fd: FormData): Promise<UploadState> {
  const me = await requireUser();
  const u = await readUpload(fd);
  if ("error" in u) return { error: u.error, attempt: Date.now() };

  const doc = db.select().from(schema.document).where(eq(schema.document.id, documentId)).get();
  if (!doc) return { error: "This document no longer exists.", attempt: Date.now() };
  const m = db.select({ number: schema.matter.number, archivedAt: schema.matter.archivedAt }).from(schema.matter).where(eq(schema.matter.id, doc.matterId)).get();
  if (!m || m.archivedAt || doc.archivedAt) return { error: "This document is archived with its matter, so it's read-only.", attempt: Date.now() };

  const rel = await store(documentId, u);
  const version = db.transaction((tx) => {
    const last = tx.select({ version: schema.documentVersion.version }).from(schema.documentVersion).where(eq(schema.documentVersion.documentId, documentId)).orderBy(desc(schema.documentVersion.version)).get();
    const next = (last?.version ?? 0) + 1;
    tx.insert(schema.documentVersion).values({
      id: crypto.randomUUID(), documentId, version: next, fileName: u.fileName, mimeType: DOCUMENT_TYPES[u.ext].mime, sizeBytes: u.buf.length, storedPath: rel, uploadedById: me.id,
    }).run();
    tx.update(schema.document).set({ updatedAt: new Date() }).where(eq(schema.document.id, documentId)).run();
    audit(tx, me, "update", "document", documentId, `Uploaded version ${next} of "${doc.title}" ("${u.fileName}", ${formatBytes(u.buf.length)}) on ${m.number}`);
    return next;
  });
  revalidatePath(`/documents/${documentId}`);
  revalidatePath(`/matters/${doc.matterId}`);
  return { ok: true, attempt: version };
}

export type GenerateResult = { ok: true } | { ok: false; error: string };

// F075: generate a document draft from a template and save it to the matter's Documents (v1). Nothing is sent.
export async function generateDocument(matterId: string, template: string): Promise<GenerateResult> {
  const me = await requireUser();
  if (!(template in DOC_TEMPLATES)) return { ok: false, error: "Choose a template from the list." };
  const m = db.select({ number: schema.matter.number, archivedAt: schema.matter.archivedAt }).from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { ok: false, error: "Documents can't be generated on an archived matter." };
  const out = await renderEngagementLetter(matterId);
  if (!out) return { ok: false, error: "This matter no longer exists." };

  const documentId = crypto.randomUUID();
  const rel = await store(documentId, { ext: "docx", buf: out.buffer, fileName: out.fileName });
  db.transaction((tx) => {
    tx.insert(schema.document).values({ id: documentId, matterId, title: out.fileName, createdById: me.id }).run();
    tx.insert(schema.documentVersion).values({
      id: crypto.randomUUID(), documentId, version: 1, fileName: out.fileName, mimeType: DOCUMENT_TYPES.docx.mime, sizeBytes: out.buffer.length, storedPath: rel, uploadedById: me.id,
    }).run();
    audit(tx, me, "create", "document", documentId, `Generated "${out.fileName}" from the ${DOC_TEMPLATES[template as DocTemplate]} template on ${m.number}`);
  });
  revalidatePath(`/matters/${matterId}`);
  return { ok: true };
}
