import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { renderDemandMarkdown } from "./markdown";
import { buildDemandLetter, type DemandLetter } from "./model";
import { parseLetterMarkdown } from "./parse";

// The letter as staff will send it: the human-edited Markdown when there is one, otherwise the generated letter.
// `markdown` is the editable body (no draft banner); the banner always follows the draft's approval status.
export function loadDemandLetter(draftId: string): { letter: DemandLetter; markdown: string; edited: boolean } | null {
  const base = buildDemandLetter(draftId);
  if (!base) return null;
  const d = db.select({ letterMarkdown: schema.aiDraft.letterMarkdown }).from(schema.aiDraft).where(eq(schema.aiDraft.id, draftId)).get();
  if (d?.letterMarkdown) return { letter: parseLetterMarkdown(d.letterMarkdown, base), markdown: d.letterMarkdown, edited: true };
  return { letter: base, markdown: renderDemandMarkdown(base, { banner: false }), edited: false };
}
