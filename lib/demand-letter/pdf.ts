import path from "node:path";
import PDFDocument from "pdfkit";
import { has, type Align, type Block, type Inline, type LetterDoc, type Para, type Table } from "./doc";
import type { LetterMeta } from "./load";

// PDF writer: renders the letter document (generated or edited in the app) on US Letter, 1" margins, Poppins,
// with the firm letterhead on page 1, the draft banner in the header and the firm footer on every page.
const FONT_DIR = path.join(process.cwd(), "node_modules/@fontsource/poppins/files");
const F = { regular: "poppins-latin-400-normal.woff", italic: "poppins-latin-400-italic.woff", bold: "poppins-latin-700-normal.woff", boldItalic: "poppins-latin-700-italic.woff", semibold: "poppins-latin-600-normal.woff" };
const INK = "#1A1A19", MUTED = "#6F6E69", ACCENT = "#1E5B47", BLANK = "#9A5B00", GREY = "#D9D9D9";
const SIZE = 11, GAP = 4;

const font = (bold: boolean, italic: boolean) => (bold ? (italic ? "boldItalic" : "bold") : italic ? "italic" : "regular");

export function renderLetterPdf(meta: LetterMeta, letter: LetterDoc): Promise<Buffer> {
  const doc = new PDFDocument({ size: "LETTER", margins: { top: 72, bottom: 90, left: 72, right: 72 }, bufferPages: true, info: { Title: meta.fileBase, Author: meta.firm.name } });
  for (const [name, file] of Object.entries(F)) doc.registerFont(name, path.join(FONT_DIR, file));
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const ensure = (h: number) => { if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage(); };

  // One paragraph of mixed runs; each line break starts a new line. Highlighted text (a blank to fill) is amber.
  const rich = (content: Inline[] = [], o: { align?: Align; x?: number; w?: number; size?: number; forceBold?: boolean; forceUnderline?: boolean } = {}) => {
    const x = o.x ?? left, w = o.w ?? width;
    doc.fontSize(o.size ?? SIZE);
    const lines: Inline[][] = [[]];
    for (const n of content) { if (n.type === "hardBreak") lines.push([]); else lines[lines.length - 1].push(n); }
    for (const line of lines) {
      const parts = line.map((n) => n.type === "text"
        ? { text: n.text, bold: !!o.forceBold || has(n, "bold"), italic: has(n, "italic"), underline: !!o.forceUnderline || has(n, "underline"), mark: has(n, "highlight") }
        : null).filter((p) => p !== null);
      // pdfkit drops a leading space on a continued run, so move it to the end of the previous run.
      for (let i = 1; i < parts.length; i++) {
        if (parts[i].text.startsWith(" ")) { parts[i - 1].text += " "; parts[i].text = parts[i].text.replace(/^ +/, ""); }
      }
      const visible = parts.filter((p) => p.text);
      if (!visible.length) { doc.font("regular").text(" ", x, doc.y, { width: w, lineGap: GAP }); continue; }
      const align = o.align ?? "left";
      visible.forEach((p, i) => {
        doc.font(font(p.bold, p.italic)).fillColor(p.mark ? BLANK : INK)
          .text(p.text, ...((i === 0 ? [x, doc.y] : []) as [number, number]), {
            width: w, align, lineGap: GAP, continued: i < visible.length - 1, underline: p.underline,
          });
      });
    }
    doc.fillColor(INK).fontSize(SIZE);
  };

  const indentOf = (p: { attrs?: { indent?: number } }) => (p.attrs?.indent ? { x: left + width / 2, w: width / 2 } : { x: left, w: width });

  const table = (t: Table) => {
    const ncols = Math.max(...t.content.map((r) => r.content.reduce((s, c) => s + (c.attrs?.colspan ?? 1), 0)));
    const fr = ncols === 4 ? [0.46, 0.18, 0.18, 0.18] : Array.from({ length: ncols }, () => 1 / ncols);
    const cols = fr.map((f) => f * width);
    ensure(80);
    for (const r of t.content) {
      doc.fontSize(10);
      let ci = 0;
      const cells = r.content.map((c) => {
        const span = c.attrs?.colspan ?? 1;
        const w = cols.slice(ci, ci + span).reduce((a, b) => a + b, 0);
        ci += span;
        return { c, w };
      });
      const textH = (c: (typeof cells)[number]) => c.c.content.reduce((h, p) => {
        const text = (p.content ?? []).map((n) => (n.type === "text" ? n.text : "\n")).join("") || " ";
        return h + doc.font(c.c.type === "tableHeader" ? "bold" : "regular").heightOfString(text, { width: c.w - 12, lineGap: 2 });
      }, 0);
      const h = Math.max(...cells.map(textH)) + 14;
      ensure(h);
      const y = doc.y;
      let x = left;
      for (const cell of cells) {
        if (cell.c.type === "tableHeader") doc.rect(x, y, cell.w, h).fill(GREY);
        doc.rect(x, y, cell.w, h).lineWidth(0.75).strokeColor(INK).stroke();
        doc.y = y + 7;
        for (const p of cell.c.content) rich(p.content, { align: p.attrs?.textAlign ?? "left", x: x + 6, w: cell.w - 12, size: 10, forceBold: cell.c.type === "tableHeader" });
        x += cell.w;
      }
      doc.y = y + h;
      doc.x = left;
    }
    doc.fontSize(SIZE).moveDown(0.8);
  };

  const block = (b: Block) => {
    switch (b.type) {
      case "paragraph": {
        const { x, w } = indentOf(b);
        rich(b.content, { align: b.attrs?.textAlign ?? "left", x, w });
        doc.moveDown(b.attrs?.indent ? 0.35 : 0.8);
        break;
      }
      case "heading": {
        ensure(60); doc.moveDown(0.5);
        const { x, w } = indentOf(b);
        rich(b.content, { align: b.attrs.textAlign ?? (b.attrs.level === 2 ? "center" : "left"), x, w, forceBold: true, forceUnderline: true });
        doc.moveDown(0.6);
        break;
      }
      case "bulletList": case "orderedList": {
        let n = b.type === "orderedList" ? b.attrs?.start ?? 1 : 0;
        for (const li of b.content) {
          ensure(30);
          const y = doc.y;
          doc.font("regular").fontSize(SIZE).fillColor(INK).text(b.type === "orderedList" ? `${n++}.` : "•", left + 18, y, { width: 20 });
          doc.y = y;
          li.content.forEach((p: Para, i) => { rich(p.content, { align: p.attrs?.textAlign ?? "left", x: left + 40, w: width - 40 }); if (i < li.content.length - 1) doc.moveDown(0.2); });
          doc.moveDown(0.2);
        }
        doc.moveDown(0.6);
        break;
      }
      case "table": table(b); break;
    }
  };

  // Letterhead: firm mark + name, centered.
  const markSize = 26;
  const nameW = doc.font("semibold").fontSize(20).widthOfString(meta.firm.name);
  const startX = left + (width - (markSize + 10 + nameW)) / 2;
  doc.roundedRect(startX, 50, markSize, markSize, 5).fill(INK);
  doc.font("bold").fontSize(15).fillColor("#F3F3F1").text("M", startX, 54, { width: markSize, align: "center" });
  doc.font("semibold").fontSize(20).fillColor(INK).text(meta.firm.name, startX + markSize + 10, 51);
  doc.moveTo(left + width / 2 - 60, 86).lineTo(left + width / 2 + 60, 86).lineWidth(0.75).strokeColor(ACCENT).stroke();
  doc.y = 118;
  doc.fontSize(SIZE);
  letter.content.forEach(block);

  // Header (draft banner) and footer on every page.
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // footer sits below the body margin; don't let it spill onto a new page
    const bottom = doc.page.height - 50;
    doc.moveTo(left, bottom - 8).lineTo(left + width, bottom - 8).lineWidth(2).strokeColor(ACCENT).stroke();
    doc.font("regular").fontSize(8.5).fillColor(MUTED)
      .text(`${meta.firm.addressLines.join(", ")}   ·   ${meta.firm.phone}   ·   ${meta.firm.website}`, left, bottom, { width, align: "center", lineBreak: false });
    doc.text(`Page ${i + 1} of ${range.count}`, left, bottom + 12, { width, align: "center", lineBreak: false });
    if (meta.draftBanner) {
      doc.font("bold").fontSize(9).fillColor(BLANK).text(meta.draftBanner.toUpperCase(), left, 30, { width, align: "center", lineBreak: false });
    }
  }
  doc.end();
  return done;
}
