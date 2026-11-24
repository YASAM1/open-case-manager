// The editable letter body as a word-processor document (TipTap/ProseMirror JSON). The in-app editor edits it,
// and the PDF, Word and Markdown writers render it, so all of them show exactly the same letter.
// The letterhead, footer and draft banner are not part of the document: they always come from the firm and
// the draft's approval status. Safe to import on the client (no database access).
export type Align = "left" | "center" | "right" | "justify";
export type MarkType = "bold" | "italic" | "underline" | "highlight";
export type Mark = { type: MarkType };
export type Inline = { type: "text"; text: string; marks?: Mark[] } | { type: "hardBreak" };
export type BlockAttrs = { textAlign?: Align | null; indent?: number };
export type Para = { type: "paragraph"; attrs?: BlockAttrs; content?: Inline[] };
export type Heading = { type: "heading"; attrs: BlockAttrs & { level: 2 | 3 }; content?: Inline[] };
export type ListItem = { type: "listItem"; content: Para[] };
export type List = { type: "bulletList" | "orderedList"; attrs?: { start?: number }; content: ListItem[] };
export type Cell = { type: "tableCell" | "tableHeader"; attrs?: { colspan?: number; rowspan?: number; colwidth?: number[] | null }; content: Para[] };
export type Row = { type: "tableRow"; content: Cell[] };
export type Table = { type: "table"; content: Row[] };
export type Block = Para | Heading | List | Table;
export type LetterDoc = { type: "doc"; content: Block[] };

export const MAX_DOC_CHARS = 100_000;

// ── Sanitize: rebuild a clean document from untrusted JSON (the browser's save). Unknown nodes, marks and
// attributes are dropped, so nothing but letter text and formatting is ever stored or exported.
const MARKS: MarkType[] = ["bold", "italic", "underline", "highlight"];
const ALIGNS: Align[] = ["left", "center", "right", "justify"];
type Raw = { type?: unknown; text?: unknown; marks?: unknown; attrs?: Record<string, unknown>; content?: unknown };
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);

function cleanInline(nodes: unknown, budget: { chars: number; nodes: number }): Inline[] {
  const out: Inline[] = [];
  for (const n of arr(nodes)) {
    if (--budget.nodes < 0) break;
    if (n.type === "hardBreak") { out.push({ type: "hardBreak" }); continue; }
    if (n.type !== "text" || typeof n.text !== "string" || !n.text) continue;
    budget.chars -= n.text.length;
    const marks = arr(n.marks).map((m) => m.type).filter((t): t is MarkType => MARKS.includes(t as MarkType));
    out.push(marks.length ? { type: "text", text: n.text, marks: [...new Set(marks)].map((type) => ({ type })) } : { type: "text", text: n.text });
  }
  return out;
}
function cleanAttrs(a: Record<string, unknown> = {}): BlockAttrs {
  const out: BlockAttrs = {};
  if (ALIGNS.includes(a.textAlign as Align)) out.textAlign = a.textAlign as Align;
  if (a.indent === 1) out.indent = 1;
  return out;
}
function cleanPara(n: Raw, b: { chars: number; nodes: number }): Para {
  const content = cleanInline(n.content, b);
  const attrs = cleanAttrs(n.attrs);
  return { type: "paragraph", ...(Object.keys(attrs).length ? { attrs } : {}), ...(content.length ? { content } : {}) };
}
function cleanBlocks(nodes: unknown, b: { chars: number; nodes: number }): Block[] {
  const out: Block[] = [];
  for (const n of arr(nodes)) {
    if (--b.nodes < 0) break;
    switch (n.type) {
      case "paragraph": out.push(cleanPara(n, b)); break;
      case "heading": {
        const content = cleanInline(n.content, b);
        out.push({ type: "heading", attrs: { ...cleanAttrs(n.attrs), level: n.attrs?.level === 3 ? 3 : 2 }, ...(content.length ? { content } : {}) });
        break;
      }
      case "bulletList": case "orderedList": {
        const items = arr(n.content).filter((li) => li.type === "listItem").map((li) => ({
          type: "listItem" as const,
          content: arr(li.content).filter((p) => p.type === "paragraph").map((p) => cleanPara(p, b)),
        })).filter((li) => li.content.length);
        const start = typeof n.attrs?.start === "number" && n.attrs.start > 1 ? Math.floor(n.attrs.start) : undefined;
        if (items.length) out.push({ type: n.type, ...(start && n.type === "orderedList" ? { attrs: { start } } : {}), content: items });
        break;
      }
      case "table": {
        const rows = arr(n.content).filter((r) => r.type === "tableRow").map((r) => ({
          type: "tableRow" as const,
          content: arr(r.content).filter((c) => c.type === "tableCell" || c.type === "tableHeader").map((c) => {
            const colspan = typeof c.attrs?.colspan === "number" && c.attrs.colspan > 1 ? Math.min(Math.floor(c.attrs.colspan), 12) : undefined;
            const paras = arr(c.content).filter((p) => p.type === "paragraph").map((p) => cleanPara(p, b));
            return { type: c.type as Cell["type"], ...(colspan ? { attrs: { colspan } } : {}), content: paras.length ? paras : [{ type: "paragraph" as const }] };
          }),
        })).filter((r) => r.content.length);
        if (rows.length) out.push({ type: "table", content: rows });
        break;
      }
    }
  }
  return out;
}

export function sanitizeDoc(input: unknown): { ok: true; doc: LetterDoc } | { ok: false; error: string } {
  const raw = input as Raw | null;
  if (!raw || raw.type !== "doc") return { ok: false, error: "That isn't a letter document." };
  const budget = { chars: MAX_DOC_CHARS, nodes: 10_000 };
  const content = cleanBlocks(raw.content, budget);
  if (budget.chars < 0 || budget.nodes < 0) return { ok: false, error: "The letter is too long." };
  if (!content.some((blk) => docText({ type: "doc", content: [blk] }).trim())) return { ok: false, error: "The letter is empty." };
  return { ok: true, doc: { type: "doc", content } };
}

// ── Reading helpers shared by the writers and the page.
export const inlineText = (c: Inline[] = []) => c.map((n) => (n.type === "text" ? n.text : "\n")).join("");
export function docText(d: LetterDoc): string {
  const walk = (n: Block | ListItem | Row | Cell | Para): string =>
    n.type === "paragraph" || n.type === "heading" ? inlineText(n.content) : (n.content as (Block | ListItem | Row | Cell | Para)[]).map(walk).join("\n");
  return d.content.map(walk).join("\n");
}
// Highlighted text marks a blank still to fill (generated letters highlight every [BLANK]).
export function countBlanks(d: LetterDoc): number {
  let n = 0;
  const walk = (x: unknown) => {
    const node = x as { type: string; marks?: Mark[]; content?: unknown[] };
    if (node.type === "text" && node.marks?.some((m) => m.type === "highlight")) n++;
    node.content?.forEach(walk);
  };
  walk(d);
  return n;
}
export const has = (n: Inline, m: MarkType) => n.type === "text" && !!n.marks?.some((x) => x.type === m);
