import { desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { DOCUMENT_TYPES, extOf } from "@/lib/document-rules";

export type MatterDocument = {
  id: string; title: string; createdAt: Date;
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
      id: d.id, title: d.title, createdAt: d.createdAt, versions: mine.length,
      current: { id: cur.v.id, version: cur.v.version, fileName: cur.v.fileName, sizeBytes: cur.v.sizeBytes, typeLabel: ext ? DOCUMENT_TYPES[ext].label : "File", uploadedBy: cur.uploadedBy, at: cur.v.createdAt },
    }];
  });
}
