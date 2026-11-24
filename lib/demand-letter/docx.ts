import {
  AlignmentType, BorderStyle, Document, Footer, Header, HighlightColor, LevelFormat, Packer, PageNumber, Paragraph, ShadingType,
  Table, TableCell, TableRow, TextRun, UnderlineType, WidthType,
} from "docx";
import { has, type Align, type Block, type Inline, type LetterDoc, type Para, type Table as DocTable } from "./doc";
import type { LetterMeta } from "./load";

// Word writer: renders the letter document (generated or edited in the app) with the same layout as the PDF.
// Highlighted text (a blank to fill) keeps Word's yellow highlight so it's easy to find.
const FONT = "Poppins";
const SIZE = 22; // half-points = 11 pt
const ALIGN: Record<Align, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED,
};
const HALF = 4680; // twips: the signature column starts halfway across the page

function textRuns(content: Inline[] = [], o: { size?: number; bold?: boolean; underline?: boolean } = {}) {
  return content.map((n) => n.type === "hardBreak"
    ? new TextRun({ break: 1, font: FONT, size: o.size ?? SIZE })
    : new TextRun({
        text: n.text, font: FONT, size: o.size ?? SIZE,
        bold: o.bold || has(n, "bold"), italics: has(n, "italic"),
        ...(o.underline || has(n, "underline") ? { underline: { type: UnderlineType.SINGLE } } : {}),
        ...(has(n, "highlight") ? { highlight: HighlightColor.YELLOW } : {}),
      }));
}

const border = { style: BorderStyle.SINGLE, size: 6, color: "1A1A19" };
function table(t: DocTable): Table {
  const ncols = Math.max(...t.content.map((r) => r.content.reduce((s, c) => s + (c.attrs?.colspan ?? 1), 0)));
  const w = ncols === 4 ? [46, 18, 18, 18] : Array.from({ length: ncols }, () => Math.floor(100 / ncols));
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: t.content.map((r, ri) => {
      let ci = 0;
      return new TableRow({
        tableHeader: ri === 0 && r.content.every((c) => c.type === "tableHeader"),
        children: r.content.map((c) => {
          const span = c.attrs?.colspan ?? 1;
          const width = w.slice(ci, ci + span).reduce((a, b) => a + b, 0);
          ci += span;
          const header = c.type === "tableHeader";
          return new TableCell({
            width: { size: width, type: WidthType.PERCENTAGE },
            columnSpan: span > 1 ? span : undefined,
            shading: header ? { type: ShadingType.CLEAR, fill: "D9D9D9", color: "auto" } : undefined,
            borders: { top: border, bottom: border, left: border, right: border },
            margins: { top: 90, bottom: 90, left: 110, right: 110 },
            children: c.content.map((p) => new Paragraph({ alignment: ALIGN[p.attrs?.textAlign ?? "left"], children: textRuns(p.content, { size: 20, bold: header }) })),
          });
        }),
      });
    }),
  });
}

function block(b: Block): (Paragraph | Table)[] {
  const indent = (x: { attrs?: { indent?: number } }) => (x.attrs?.indent ? { indent: { left: HALF } } : {});
  switch (b.type) {
    case "paragraph":
      return [new Paragraph({
        alignment: ALIGN[b.attrs?.textAlign ?? "left"], ...indent(b),
        spacing: { after: b.attrs?.indent ? 80 : 200, line: 300 }, ...(b.attrs?.indent ? { keepNext: true } : {}),
        children: textRuns(b.content),
      })];
    case "heading":
      return [new Paragraph({
        alignment: ALIGN[b.attrs.textAlign ?? (b.attrs.level === 2 ? "center" : "left")], ...indent(b),
        spacing: { before: 240, after: 200 }, keepNext: true,
        children: textRuns(b.content, { bold: true, underline: true }),
      })];
    case "bulletList": case "orderedList":
      return b.content.flatMap((li) => li.content.map((p: Para, i) => new Paragraph({
        ...(i === 0 ? (b.type === "orderedList" ? { numbering: { reference: "letter-numbers", level: 0 } } : { bullet: { level: 0 } }) : { indent: { left: 720 } }),
        alignment: ALIGN[p.attrs?.textAlign ?? "left"], spacing: { after: 60, line: 300 },
        children: textRuns(p.content),
      })));
    case "table":
      return [table(b), new Paragraph({ children: [] })];
  }
}

export async function renderLetterDocx(meta: LetterMeta, letter: LetterDoc): Promise<Buffer> {
  const t = (text: string, o: object = {}) => new TextRun({ text, font: FONT, size: SIZE, ...o });
  const doc = new Document({
    creator: meta.firm.name,
    title: meta.fileBase,
    styles: { default: { document: { run: { font: FONT, size: SIZE, color: "1A1A19" } } } },
    numbering: { config: [{ reference: "letter-numbers", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }] },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      headers: {
        default: new Header({ children: meta.draftBanner ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [t(meta.draftBanner.toUpperCase(), { bold: true, size: 18, color: "9A5B00" })] })] : [] }),
      },
      footers: {
        default: new Footer({ children: [
          new Paragraph({ alignment: AlignmentType.CENTER, border: { top: { style: BorderStyle.SINGLE, size: 18, color: "1E5B47", space: 6 } },
            children: [t(`${meta.firm.addressLines.join(", ")}   ·   ${meta.firm.phone}   ·   ${meta.firm.website}`, { size: 17, color: "6F6E69" })] }),
          new Paragraph({ alignment: AlignmentType.CENTER, children: [t("Page ", { size: 17, color: "6F6E69" }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 17, color: "6F6E69" }), t(" of ", { size: 17, color: "6F6E69" }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 17, color: "6F6E69" })] }),
        ] }),
      },
      children: [
        // Letterhead
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [t("M", { bold: true, size: 32, color: "FFFFFF", shading: { type: ShadingType.CLEAR, fill: "1A1A19", color: "auto" } }), t("  "), t(meta.firm.name, { bold: true, size: 40 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 480 }, children: [t("—————", { color: "1E5B47" })] }),
        ...letter.content.flatMap(block),
      ],
    }],
  });
  return Packer.toBuffer(doc);
}
