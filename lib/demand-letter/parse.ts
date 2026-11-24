import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import type { DemandLetter, LetterBlock } from "./model";

// Edited Markdown -> letter model, so the PDF and Word files follow a human's edits. It reads the same
// conventions the Markdown writer uses (see markdown.ts). Anything it can't place falls back to the
// generated letter (`base`), so a heavily edited letter still exports cleanly.
type Node = { type: string; value?: string; depth?: number; children?: Node[] };

// Inline content -> text with [BLANKS] kept in brackets, plus the bold spans. Line breaks become "\n".
function inline(nodes: Node[] = []): { text: string; bold: string[] } {
  let text = "";
  const bold: string[] = [];
  const walk = (n: Node, inBold: boolean) => {
    switch (n.type) {
      case "text": text += n.value ?? ""; break;
      case "inlineCode": { const v = (n.value ?? "").trim(); text += /^\[.*\]$/.test(v) ? v : `[${v}]`; break; }
      case "break": text += "\n"; break;
      case "strong": {
        const start = text.length;
        (n.children ?? []).forEach((c) => walk(c, true));
        const span = text.slice(start).trim();
        if (span && !inBold) bold.push(span);
        break;
      }
      case "html": break; // raw HTML is never rendered or exported
      default: (n.children ?? []).forEach((c) => walk(c, inBold));
    }
  };
  nodes.forEach((n) => walk(n, false));
  return { text, bold };
}

const flat = (s: string) => s.replace(/\s*\n\s*/g, " ").trim();
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const plain = (n: Node) => inline(n.children).text;

export function parseLetterMarkdown(md: string, base: DemandLetter): DemandLetter {
  const tree = unified().use(remarkParse).use(remarkGfm).parse(md) as unknown as Node;
  const out: DemandLetter = { ...base, delivery: [], recipient: [], blocks: [] };
  let phase: "front" | "pre" | "body" | "done" = "front";
  let dateSet = false, reSet = false, salutationSet = false, signatureSet = false;

  for (const n of tree.children ?? []) {
    if (phase === "done") break;
    if (n.type === "thematicBreak") { phase = "done"; continue; } // the footer is always the firm's
    if (n.type === "heading" && n.depth === 1) continue; // letterhead is always the firm's

    if (n.type === "heading" && n.depth === 4 && phase === "front") {
      out.confidentiality = flat(plain(n)) || base.confidentiality;
      phase = "pre";
      continue;
    }

    if (n.type === "paragraph" && phase === "front") {
      const { text } = inline(n.children);
      if (!dateSet) { out.date = flat(text); dateSet = true; continue; }
      for (const l of lines(text)) (/^VIA\b/i.test(l) ? out.delivery : out.recipient).push(l);
      continue;
    }

    if (n.type === "paragraph" && phase === "pre") {
      const { text, bold } = inline(n.children);
      const t = flat(text);
      if (!reSet && /^Re:/i.test(t)) {
        const rest = t.replace(/^Re:\s*/i, "");
        const b = bold.find((x) => !/^Re:?$/i.test(x)) ?? "";
        out.re = rest.startsWith(b) && b ? { bold: b, rest: rest.slice(b.length) } : { bold: "", rest: rest };
        reSet = true;
        continue;
      }
      if (!salutationSet) { out.salutation = t; salutationSet = true; phase = "body"; continue; }
    }

    if (phase !== "body") phase = "body";
    const blocks = out.blocks;
    switch (n.type) {
      case "heading": {
        const t = flat(plain(n));
        if (!t) break;
        const m = n.depth === 3 ? t.match(/^(\d+)\.\s*(.*)$/) : null;
        if (n.depth === 3) blocks.push({ type: "numbered", n: m ? Number(m[1]) : blocks.filter((b) => b.type === "numbered").length + 1, text: m ? m[2] : t });
        else blocks.push({ type: "heading", text: t });
        break;
      }
      case "paragraph": {
        const { text, bold } = inline(n.children);
        const t = flat(text);
        if (!t) break;
        const prev = blocks[blocks.length - 1];
        // An all-italic line right under a table is the table's note ("*see medical records…*").
        const onlyEm = n.children?.length === 1 && n.children[0].type === "emphasis";
        if (prev?.type === "table" && !prev.note && onlyEm) { prev.note = t; break; }
        blocks.push(bold.length ? { type: "paragraph", text: t, boldSpans: bold } : { type: "paragraph", text: t });
        break;
      }
      case "list":
        blocks.push({ type: "bullets", items: (n.children ?? []).map((li) => flat((li.children ?? []).map(plain).join(" "))).filter(Boolean) });
        break;
      case "table": {
        const rows = (n.children ?? []).map((r) => (r.children ?? []).map((c) => flat(plain(c))));
        if (!rows.length) break;
        const [columns, ...body] = rows;
        const last = (n.children ?? [])[rows.length - 1];
        const firstCell = last?.children?.[0];
        const isTotal = body.length > 0 && firstCell?.children?.length === 1 && firstCell.children[0].type === "strong";
        const t: Extract<LetterBlock, { type: "table" }> = { type: "table", columns, rows: isTotal ? body.slice(0, -1) : body };
        if (isTotal) { const r = body[body.length - 1]; t.totalLabel = r[0]; t.total = r[r.length - 1]; }
        blocks.push(t);
        break;
      }
      case "blockquote": {
        const text = (n.children ?? []).map(plain).join("\n");
        if (/^\s*DRAFT ·/i.test(text)) break; // the banner follows approval status, not the text
        if (signatureSet) { blocks.push({ type: "paragraph", text: flat(text) }); break; }
        const ls = lines(text);
        const sIdx = ls.findIndex((l) => /^\/s\//.test(l));
        if (ls.length >= 3) {
          const attorney = sIdx >= 0 ? ls[sIdx].replace(/^\/s\/\s*/, "") : base.signature.attorney;
          const afterSig = sIdx >= 0 ? ls.slice(sIdx + 1) : ls.slice(2);
          const rest = afterSig[0] === attorney ? afterSig.slice(1) : afterSig;
          out.signature = {
            closing: ls[0],
            firm: sIdx === 1 ? base.signature.firm : ls[1],
            attorney,
            lines: rest.slice(0, -1),
            role: rest[rest.length - 1] ?? base.signature.role,
          };
          signatureSet = true;
        }
        break;
      }
      case "code":
        if (n.value?.trim()) blocks.push({ type: "paragraph", text: flat(n.value) });
        break;
      // html and anything else: never exported
    }
  }

  if (!out.delivery.length && !out.recipient.length) { out.delivery = base.delivery; out.recipient = base.recipient; }
  if (!dateSet) out.date = base.date;
  return out;
}
