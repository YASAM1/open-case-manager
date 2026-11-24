import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { sanitizeDoc, type BlockAttrs, type Block, type Inline, type LetterDoc, type Mark, type Para, type Row } from "./doc";
import { buildDemandLetter, runs, type DemandLetter, type LetterBlock } from "./model";

// What every writer needs besides the document itself: the firm, the draft banner and the file name.
export type LetterMeta = Pick<DemandLetter, "firm" | "draftBanner" | "fileBase">;

// The letter as staff will send it: the document edited in the app when there is one, otherwise the generated
// letter. The draft banner always follows the draft's approval status, never the document.
export function loadLetter(draftId: string): { meta: LetterMeta; doc: LetterDoc; edited: boolean } | null {
  const base = buildDemandLetter(draftId);
  if (!base) return null;
  const meta: LetterMeta = { firm: base.firm, draftBanner: base.draftBanner, fileBase: base.fileBase };
  const d = db.select({ letterDoc: schema.aiDraft.letterDoc }).from(schema.aiDraft).where(eq(schema.aiDraft.id, draftId)).get();
  if (d?.letterDoc) {
    const clean = sanitizeDoc(JSON.parse(d.letterDoc));
    if (clean.ok) return { meta, doc: clean.doc, edited: true };
  }
  return { meta, doc: letterToDoc(base), edited: false };
}

// ── Generated letter -> document (the starting point before anyone edits it).
function inl(text: string, opts: { bold?: string[]; allBold?: boolean; italic?: boolean; underline?: boolean } = {}): Inline[] {
  const out: Inline[] = [];
  for (const p of runs(text, opts.bold)) {
    const marks: Mark[] = [];
    if (p.blank || p.bold || opts.allBold) marks.push({ type: "bold" });
    if (opts.italic) marks.push({ type: "italic" });
    if (opts.underline) marks.push({ type: "underline" });
    if (p.blank) marks.push({ type: "highlight" });
    out.push(marks.length ? { type: "text", text: p.text, marks } : { type: "text", text: p.text });
  }
  return out;
}
const lines = (ls: Inline[][]): Inline[] => ls.flatMap((l, i) => (i ? [{ type: "hardBreak" } as Inline, ...l] : l));
const p = (content: Inline[], attrs?: BlockAttrs): Para => ({ type: "paragraph", ...(attrs ? { attrs } : {}), content });

function fromBlock(b: LetterBlock): Block[] {
  switch (b.type) {
    case "heading": return [{ type: "heading", attrs: { level: 2, textAlign: "center" }, content: inl(b.text.replace(/:$/, "")) }];
    case "numbered": return [{ type: "heading", attrs: { level: 3 }, content: inl(`${b.n}.  ${b.text}`) }];
    case "paragraph": return [p(inl(b.text, { bold: b.boldSpans }), { textAlign: "justify" })];
    case "bullets": return [{ type: "bulletList", content: b.items.map((t) => ({ type: "listItem", content: [p(inl(t))] })) }];
    case "table": {
      const right = (i: number) => (i > 0 ? { textAlign: "right" as const } : undefined);
      const rows: Row[] = [
        { type: "tableRow", content: b.columns.map((c, i) => ({ type: "tableHeader", content: [p(inl(c), right(i))] })) },
        ...b.rows.map((r): Row => ({ type: "tableRow", content: r.map((c, i) => ({ type: "tableCell", content: [p(inl(c), right(i))] })) })),
      ];
      if (b.totalLabel || b.total) {
        rows.push({ type: "tableRow", content: [
          { type: "tableHeader", attrs: { colspan: b.columns.length - 1 }, content: [p(inl(b.totalLabel ?? ""), { textAlign: "right" })] },
          { type: "tableHeader", content: [p(inl(b.total ?? ""), { textAlign: "right" })] },
        ] });
      }
      return [{ type: "table", content: rows }, ...(b.note ? [p(inl(b.note, { italic: true }))] : [])];
    }
  }
}

export function letterToDoc(l: DemandLetter): LetterDoc {
  const sig = { indent: 1 } as const;
  return {
    type: "doc",
    content: [
      p(inl(l.date)),
      p(lines([
        ...l.delivery.map((d) => { const [label, ...rest] = d.split(":"); return [...inl(`${label}:`, { allBold: true, italic: true }), ...inl(` ${rest.join(":").trim()}`)]; }),
        ...l.recipient.map((r) => inl(r)),
      ])),
      p(inl(l.confidentiality, { allBold: true }), { textAlign: "center" }),
      p([...inl("Re:", { allBold: true }), { type: "text", text: "  " }, ...inl(`${l.re.bold}${l.re.rest}`, { bold: [l.re.bold] })]),
      p(inl(l.salutation), { textAlign: "justify" }),
      ...l.blocks.flatMap(fromBlock),
      p(inl(l.signature.closing), sig),
      p(inl(l.signature.firm, { allBold: true }), sig),
      p(inl(`/s/ ${l.signature.attorney}`, { italic: true, underline: true }), sig),
      p(lines([inl(l.signature.attorney), ...l.signature.lines.map((x) => inl(x))]), sig),
      p(inl(l.signature.role, { allBold: true }), sig),
    ],
  };
}
