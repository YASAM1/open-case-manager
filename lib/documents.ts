import { desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { DOCUMENT_TYPES, extOf } from "@/lib/document-rules";

export type MatterDocument = {
  id: string; title: string; createdAt: Date; archivedAt: Date | null;
  current: { id: string; version: number; fileName: string; sizeBytes: number; typeLabel: string; uploadedBy: string; at: Date };
  versions: number;
};

// Documents on a matter (F047), newest first, each with its current (latest) version.
export function listMatterDocuments(matterId: string): MatterDocument[] {
  const docs = db.select().from(schema.document).where(eq(schema.document.matterId, matterId)).orderBy(desc(schema.document.createdAt)).all();
  if (!docs.length) return [];
  const versions = db
    .select({ v: schema.documentVersion, uploadedBy: schema.user.name })
    .from(schema.documentVersion)
    .innerJoin(schema.user, eq(schema.user.id, schema.documentVersion.uploadedById))
    .where(inArray(schema.documentVersion.documentId, docs.map((d) => d.id)))
    .all();
  return docs.flatMap((d) => {
    const mine = versions.filter((x) => x.v.documentId === d.id).sort((a, b) => b.v.version - a.v.version);
    const cur = mine[0];
    if (!cur) return [];
    const ext = extOf(cur.v.fileName);
    return [{
      id: d.id, title: d.title, createdAt: d.createdAt, archivedAt: d.archivedAt, versions: mine.length,
      current: { id: cur.v.id, version: cur.v.version, fileName: cur.v.fileName, sizeBytes: cur.v.sizeBytes, typeLabel: ext ? DOCUMENT_TYPES[ext].label : "File", uploadedBy: cur.uploadedBy, at: cur.v.createdAt },
    }];
  });
}

// One document with its matter and every version, newest first (F049).
export function getDocument(documentId: string) {
  const doc = db.select().from(schema.document).where(eq(schema.document.id, documentId)).get();
  if (!doc) return null;
  const matter = db.select({ id: schema.matter.id, number: schema.matter.number, name: schema.matter.name, archivedAt: schema.matter.archivedAt })
    .from(schema.matter).where(eq(schema.matter.id, doc.matterId)).get();
  if (!matter) return null;
  const versions = db
    .select({ id: schema.documentVersion.id, version: schema.documentVersion.version, fileName: schema.documentVersion.fileName, sizeBytes: schema.documentVersion.sizeBytes, at: schema.documentVersion.createdAt, uploadedBy: schema.user.name })
    .from(schema.documentVersion)
    .innerJoin(schema.user, eq(schema.user.id, schema.documentVersion.uploadedById))
    .where(eq(schema.documentVersion.documentId, documentId))
    .orderBy(desc(schema.documentVersion.version))
    .all()
    .map((v) => ({ ...v, typeLabel: (() => { const e = extOf(v.fileName); return e ? DOCUMENT_TYPES[e].label : "File"; })() }));
  return { doc, matter, versions };
}
