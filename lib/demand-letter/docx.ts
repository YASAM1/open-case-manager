import {
  AlignmentType, BorderStyle, Document, Footer, Header, HighlightColor, Packer, PageNumber, Paragraph, ShadingType,
  Table, TableCell, TableRow, TabStopType, TextRun, UnderlineType, WidthType,
} from "docx";
import { runs, type DemandLetter, type LetterBlock } from "./model";

// Word writer: same layout as the PDF. [BLANKS] get Word's yellow highlight so they're easy to find and fill.
const FONT = "Poppins";
const SIZE = 22; // half-points = 11 pt
const after = (pt: number) => ({ after: pt * 20 });

function richRuns(text: string, opts: { bold?: string[]; italic?: boolean; allBold?: boolean } = {}) {
  return runs(text, opts.bold).map((p) => new TextRun({
    text: p.text, font: FONT, size: SIZE, bold: opts.allBold || p.bold || p.blank, italics: opts.italic,
    ...(p.blank ? { highlight: HighlightColor.YELLOW } : {}),
  }));
}

const border = { style: BorderStyle.SINGLE, size: 6, color: "1A1A19" };
const cell = (text: string, o: { width: number; header?: boolean; bold?: boolean; right?: boolean; span?: number }) =>
  new TableCell({
    width: { size: o.width, type: WidthType.PERCENTAGE },
    columnSpan: o.span,
    shading: o.header ? { type: ShadingType.CLEAR, fill: "D9D9D9", color: "auto" } : undefined,
    borders: { top: border, bottom: border, left: border, right: border },
    margins: { top: 90, bottom: 90, left: 110, right: 110 },
    children: [new Paragraph({ alignment: o.right ? AlignmentType.RIGHT : AlignmentType.LEFT, children: richRuns(text, { allBold: o.header || o.bold }) })],
  });

function block(b: LetterBlock): (Paragraph | Table)[] {
  switch (b.type) {
    case "heading":
      return [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 240, after: 200 }, keepNext: true,
        children: [new TextRun({ text: b.text.replace(/:$/, ""), font: FONT, size: SIZE, bold: true, underline: { type: UnderlineType.SINGLE } })] })];
    case "numbered":
      return [new Paragraph({ spacing: { before: 240, after: 200 }, keepNext: true, tabStops: [{ type: TabStopType.LEFT, position: 720 }],
        children: [new TextRun({ text: `${b.n}.\t`, font: FONT, size: SIZE, bold: true }), new TextRun({ text: b.text, font: FONT, size: SIZE, bold: true, underline: { type: UnderlineType.SINGLE } })] })];
    case "paragraph":
      return [new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { ...after(10), line: 300 }, children: richRuns(b.text, { bold: b.boldSpans }) })];
    case "bullets":
      return b.items.map((t) => new Paragraph({ bullet: { level: 0 }, spacing: { line: 300 }, children: richRuns(t) }));
    case "table": {
      const w = b.columns.length === 4 ? [46, 18, 18, 18] : b.columns.map(() => Math.floor(100 / b.columns.length));
      const lastW = w[w.length - 1];
      return [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({ tableHeader: true, children: b.columns.map((c, i) => cell(c, { width: w[i], header: true, right: i > 0 })) }),
            ...b.rows.map((r) => new TableRow({ children: r.map((c, i) => cell(c, { width: w[i], right: i > 0 })) })),
            ...(b.totalLabel || b.total ? [new TableRow({ children: [cell(b.totalLabel ?? "", { width: 100 - lastW, span: w.length - 1, header: true, right: true }), cell(b.total ?? "", { width: lastW, header: true, right: true })] })] : []),
          ],
        }),
        ...(b.note ? [new Paragraph({ spacing: after(10), children: [new TextRun({ text: b.note, font: FONT, size: 20, italics: true })] })] : [new Paragraph({ children: [] })]),
      ];
    }
  }
}

export async function renderDemandDocx(l: DemandLetter): Promise<Buffer> {
  const sigIndent = { left: 4680 }; // right half of the page, like the reference
  const sig = (children: TextRun[], extra: object = {}) => new Paragraph({ indent: sigIndent, children, ...extra });
  const t = (text: string, o: object = {}) => new TextRun({ text, font: FONT, size: SIZE, ...o });

  const doc = new Document({
    creator: l.firm.name,
    title: l.fileBase,
    styles: { default: { document: { run: { font: FONT, size: SIZE, color: "1A1A19" } } } },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      headers: {
        default: new Header({ children: [
          ...(l.draftBanner ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [t(l.draftBanner.toUpperCase(), { bold: true, size: 18, color: "9A5B00" })] })] : []),
        ] }),
      },
      footers: {
        default: new Footer({ children: [
          new Paragraph({ alignment: AlignmentType.CENTER, border: { top: { style: BorderStyle.SINGLE, size: 18, color: "1E5B47", space: 6 } },
            children: [t(`${l.firm.addressLines.join(", ")}   ·   ${l.firm.phone}   ·   ${l.firm.website}`, { size: 17, color: "6F6E69" })] }),
          new Paragraph({ alignment: AlignmentType.CENTER, children: [t("Page ", { size: 17, color: "6F6E69" }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 17, color: "6F6E69" }), t(" of ", { size: 17, color: "6F6E69" }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 17, color: "6F6E69" })] }),
        ] }),
      },
      children: [
        // Letterhead
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: after(2), children: [t("M", { bold: true, size: 32, color: "FFFFFF", shading: { type: ShadingType.CLEAR, fill: "1A1A19", color: "auto" } }), t("  "), t(l.firm.name, { bold: true, size: 40 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: after(24), children: [t("—————", { color: "1E5B47" })] }),
        new Paragraph({ spacing: after(18), children: [t(l.date)] }),
        ...l.delivery.map((line) => new Paragraph({ children: richRuns(line, { bold: [line.split(":")[0] + ":"], italic: true }) })),
        ...l.recipient.map((line) => new Paragraph({ children: richRuns(line) })),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 240, after: 240 }, indent: { left: 600, right: 600 }, children: [t(l.confidentiality, { bold: true })] }),
        new Paragraph({ spacing: after(12), indent: { left: 720, hanging: 720 }, tabStops: [{ type: TabStopType.LEFT, position: 720 }],
          children: [t("Re:\t", { bold: true }), ...richRuns(`${l.re.bold}${l.re.rest}`, { bold: [l.re.bold] })] }),
        new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: after(10), children: richRuns(l.salutation) }),
        ...l.blocks.flatMap(block),
        sig([t(l.signature.closing)], { spacing: { before: 360, after: 120 }, keepNext: true }),
        sig([t(l.signature.firm, { bold: true })], { spacing: after(6), keepNext: true }),
        sig([t(`/s/ ${l.signature.attorney}`, { italics: true, size: 26, underline: { type: UnderlineType.SINGLE } })], { keepNext: true }),
        sig([t(l.signature.attorney)], { keepNext: true }),
        ...l.signature.lines.map((line) => sig(richRuns(line), { keepNext: true })),
        sig([t(l.signature.role, { bold: true })], { spacing: { before: 200 } }),
      ],
    }],
  });
  return Packer.toBuffer(doc);
}
