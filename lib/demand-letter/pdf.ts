import path from "node:path";
import PDFDocument from "pdfkit";
import { runs, type DemandLetter, type LetterBlock } from "./model";

// PDF writer: US Letter, 1" margins, Poppins (geometric sans like the reference), justified body,
// centered underlined section headings, bordered tables with grey header rows, signature block on the right.
const FONT_DIR = path.join(process.cwd(), "node_modules/@fontsource/poppins/files");
const F = { regular: "poppins-latin-400-normal.woff", italic: "poppins-latin-400-italic.woff", bold: "poppins-latin-700-normal.woff", boldItalic: "poppins-latin-700-italic.woff", semibold: "poppins-latin-600-normal.woff" };
const INK = "#1A1A19", MUTED = "#6F6E69", ACCENT = "#1E5B47", BLANK = "#9A5B00", GREY = "#D9D9D9";
const SIZE = 11, GAP = 4;

export function renderDemandPdf(l: DemandLetter): Promise<Buffer> {
  const doc = new PDFDocument({ size: "LETTER", margins: { top: 72, bottom: 90, left: 72, right: 72 }, bufferPages: true, info: { Title: l.fileBase, Author: l.firm.name } });
  for (const [name, file] of Object.entries(F)) doc.registerFont(name, path.join(FONT_DIR, file));
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;

  // Mixed runs (plain / bold / [BLANK]) in one flowing paragraph.
  const rich = (text: string, opts: { align?: "left" | "justify" | "center"; bold?: string[]; italic?: boolean; x?: number; w?: number } = {}) => {
    // pdfkit drops a leading space on a continued run, so move it to the end of the previous run.
    const parts = runs(text, opts.bold).map((p) => ({ ...p }));
    for (let i = 1; i < parts.length; i++) {
      if (parts[i].text.startsWith(" ")) { parts[i - 1].text += " "; parts[i].text = parts[i].text.replace(/^ +/, ""); }
    }
    parts.forEach((p, i) => {
      doc.font(p.blank || p.bold ? (opts.italic ? "boldItalic" : "bold") : opts.italic ? "italic" : "regular")
        .fillColor(p.blank ? BLANK : INK)
        .text(p.text, ...((i === 0 ? [opts.x ?? left, doc.y] : []) as [number, number]), {
          width: opts.w ?? width, align: opts.align ?? "justify", lineGap: GAP, continued: i < parts.length - 1,
        });
    });
    doc.fillColor(INK);
  };

  const ensure = (h: number) => { if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage(); };

  // Letterhead: firm mark + name, centered.
  const markSize = 26;
  const nameW = doc.font("semibold").fontSize(20).widthOfString(l.firm.name);
  const startX = left + (width - (markSize + 10 + nameW)) / 2;
  doc.roundedRect(startX, 50, markSize, markSize, 5).fill(INK);
  doc.font("bold").fontSize(15).fillColor("#F3F3F1").text("M", startX, 54, { width: markSize, align: "center" });
  doc.font("semibold").fontSize(20).fillColor(INK).text(l.firm.name, startX + markSize + 10, 51);
  doc.moveTo(left + width / 2 - 60, 86).lineTo(left + width / 2 + 60, 86).lineWidth(0.75).strokeColor(ACCENT).stroke();
  doc.y = 118;

  doc.fontSize(SIZE).font("regular").fillColor(INK).text(l.date, left, doc.y);
  doc.moveDown(1.6);
  for (const line of l.delivery) rich(line.replace(/^(VIA [A-Z]+:)/, "$1"), { align: "left", bold: [line.split(":")[0] + ":"], italic: true });
  for (const line of l.recipient) rich(line, { align: "left" });
  doc.moveDown(1);
  doc.font("bold").text(l.confidentiality, left + 30, doc.y, { width: width - 60, align: "center", lineGap: GAP });
  doc.moveDown(1);

  // "Re:" with a hanging indent, like the reference.
  const reY = doc.y;
  doc.font("bold").text("Re:", left, reY);
  doc.y = reY;
  rich(`${l.re.bold}${l.re.rest}`, { align: "left", bold: [l.re.bold], x: left + 50, w: width - 50 });
  doc.moveDown(1);
  rich(l.salutation, { align: "justify" });
  doc.moveDown(0.8);

  const block = (b: LetterBlock) => {
    switch (b.type) {
      case "heading":
        ensure(60); doc.moveDown(0.6);
        doc.font("bold").fontSize(SIZE).text(b.text.replace(/:$/, ""), left, doc.y, { width, align: "center", underline: true });
        doc.moveDown(0.6); break;
      case "numbered": {
        ensure(60); doc.moveDown(0.6);
        const y = doc.y;
        doc.font("bold").text(`${b.n}.`, left, y);
        doc.font("bold").text(b.text, left + 36, y, { underline: true, width: width - 36 });
        doc.moveDown(0.6); break;
      }
      case "paragraph":
        rich(b.text, { bold: b.boldSpans }); doc.moveDown(0.8); break;
      case "bullets":
        for (const item of b.items) { ensure(30); doc.font("regular").text(`•  ${item}`, left + 40, doc.y, { width: width - 40, lineGap: GAP }); }
        doc.moveDown(0.8); break;
      case "table": {
        const cols = (b.columns.length === 4 ? [0.46, 0.18, 0.18, 0.18] : b.columns.map(() => 1 / b.columns.length)).map((f) => f * width);
        const last = cols.length - 1;
        const row = (cells: string[], opts: { header?: boolean; fill?: string; boldCells?: boolean; merge?: boolean }) => {
          doc.fontSize(10);
          const heights = cells.map((c, i) => doc.font(opts.header || opts.boldCells ? "bold" : "regular").heightOfString(c, { width: (opts.merge && i === 0 ? width - cols[last] : opts.merge ? cols[last] : cols[i]) - 12 }));
          const h = Math.max(...heights) + 14;
          ensure(h);
          const y = doc.y;
          let x = left;
          cells.forEach((c, i) => {
            const w = opts.merge && i === 0 ? width - cols[last] : cols[opts.merge ? last : i];
            if (opts.fill) doc.rect(x, y, w, h).fill(opts.fill);
            doc.rect(x, y, w, h).lineWidth(0.75).strokeColor(INK).stroke();
            const p = runs(c)[0];
            doc.font(opts.header || opts.boldCells ? "bold" : "regular").fillColor(p?.blank ? BLANK : INK)
              .text(c, x + 6, y + 7, { width: w - 12, align: i === 0 && !opts.merge ? "left" : "right" });
            x += w;
          });
          doc.fillColor(INK);
          doc.y = y + h;
          doc.x = left;
        };
        ensure(80);
        row(b.columns, { header: true, fill: GREY });
        for (const r of b.rows) row(r, {});
        if (b.totalLabel || b.total) row([b.totalLabel ?? "", b.total ?? ""], { fill: GREY, boldCells: true, merge: true });
        doc.fontSize(SIZE);
        if (b.note) { doc.moveDown(0.2); doc.font("italic").fontSize(10).text(b.note, left, doc.y, { width }); doc.fontSize(SIZE); }
        doc.moveDown(0.8); break;
      }
    }
  };
  doc.fontSize(SIZE);
  l.blocks.forEach(block);

  // Signature block on the right half.
  ensure(170);
  doc.moveDown(1);
  const sx = left + width / 2;
  const sw = width / 2;
  doc.font("regular").fontSize(SIZE).text(l.signature.closing, sx, doc.y, { width: sw });
  doc.moveDown(0.5);
  doc.font("bold").text(l.signature.firm, sx, doc.y, { width: sw });
  doc.moveDown(0.4);
  doc.font("italic").fontSize(13).text(`/s/ ${l.signature.attorney}`, sx, doc.y, { width: sw, underline: true });
  doc.font("regular").fontSize(SIZE).text(l.signature.attorney, sx, doc.y, { width: sw });
  for (const line of l.signature.lines) rich(line, { align: "left", x: sx, w: sw });
  doc.moveDown(0.6);
  doc.font("bold").text(l.signature.role, sx, doc.y, { width: sw });

  // Header (draft banner) and footer on every page.
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // footer sits below the body margin; don't let it spill onto a new page
    const bottom = doc.page.height - 50;
    doc.moveTo(left, bottom - 8).lineTo(left + width, bottom - 8).lineWidth(2).strokeColor(ACCENT).stroke();
    doc.font("regular").fontSize(8.5).fillColor(MUTED)
      .text(`${l.firm.addressLines.join(", ")}   ·   ${l.firm.phone}   ·   ${l.firm.website}`, left, bottom, { width, align: "center", lineBreak: false });
    doc.text(`Page ${i + 1} of ${range.count}`, left, bottom + 12, { width, align: "center", lineBreak: false });
    if (l.draftBanner) {
      doc.font("bold").fontSize(9).fillColor(BLANK).text(l.draftBanner.toUpperCase(), left, 30, { width, align: "center", lineBreak: false });
    }
  }
  doc.end();
  return done;
}
