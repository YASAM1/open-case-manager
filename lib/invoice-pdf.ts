import path from "node:path";
import PDFDocument from "pdfkit";
import { describeFee } from "@/lib/fees";
import { formatMoney } from "@/lib/format";
import type { InvoiceView } from "@/lib/invoices";

// Invoice PDF (F059): firm letterhead, bill-to, matter, line items and total. Drafts carry a DRAFT banner.
const FONT_DIR = path.join(process.cwd(), "node_modules/@fontsource/poppins/files");
const INK = "#1A1A19", MUTED = "#6F6E69", ACCENT = "#1E5B47", WARN = "#9A5B00", LINE = "#D9D9D6", SOFT = "#F3F3F1";
const longDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export function renderInvoicePdf(v: InvoiceView): Promise<Buffer> {
  const { invoice: inv, matter: m, lines, firm, client } = v;
  const doc = new PDFDocument({ size: "LETTER", margins: { top: 64, bottom: 72, left: 64, right: 64 }, bufferPages: true, info: { Title: `${inv.number} · ${firm.name}`, Author: firm.name } });
  doc.registerFont("regular", path.join(FONT_DIR, "poppins-latin-400-normal.woff"));
  doc.registerFont("medium", path.join(FONT_DIR, "poppins-latin-600-normal.woff"));
  doc.registerFont("bold", path.join(FONT_DIR, "poppins-latin-700-normal.woff"));
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((r) => doc.on("end", () => r(Buffer.concat(chunks))));
  const L = doc.page.margins.left, W = doc.page.width - L - doc.page.margins.right;

  // Letterhead (left) and invoice block (right).
  doc.roundedRect(L, 64, 24, 24, 5).fill(INK);
  doc.font("bold").fontSize(13).fillColor("#F3F3F1").text("M", L, 68, { width: 24, align: "center" });
  doc.font("medium").fontSize(16).fillColor(INK).text(firm.name, L + 34, 66);
  doc.font("regular").fontSize(9).fillColor(MUTED).text([...firm.addressLines, firm.phone, firm.email].join("\n"), L, 100, { lineGap: 2 });
  doc.font("bold").fontSize(22).fillColor(INK).text("INVOICE", L, 62, { width: W, align: "right" });
  doc.font("regular").fontSize(9.5).fillColor(MUTED);
  const meta: [string, string][] = [["Invoice", inv.number], ["Issued", longDate(inv.issuedOn)], ["Due", longDate(inv.dueOn)], ["Matter", m.number]];
  meta.forEach(([k, val], i) => {
    doc.fillColor(MUTED).text(k, L + W - 220, 96 + i * 15, { width: 80, align: "right" });
    doc.fillColor(INK).font("medium").text(val, L + W - 130, 96 + i * 15, { width: 130, align: "right" }).font("regular");
  });
  if (inv.status === "draft") {
    doc.roundedRect(L + W - 120, 160, 120, 20, 4).fill("#FBF3DF");
    doc.font("bold").fontSize(8.5).fillColor(WARN).text("DRAFT · NOT SENT", L + W - 120, 166, { width: 120, align: "center" });
  }

  // Bill to.
  let y = 200;
  doc.moveTo(L, y).lineTo(L + W, y).lineWidth(0.75).strokeColor(LINE).stroke();
  y += 14;
  doc.font("medium").fontSize(8.5).fillColor(MUTED).text("BILL TO", L, y);
  doc.text("MATTER", L + W / 2, y);
  doc.font("medium").fontSize(11).fillColor(INK).text(client.name, L, y + 14);
  doc.font("regular").fontSize(9.5).fillColor(MUTED).text(client.email ?? "", L, y + 30);
  doc.font("medium").fontSize(11).fillColor(INK).text(m.name, L + W / 2, y + 14, { width: W / 2 });
  doc.font("regular").fontSize(9.5).fillColor(MUTED).text(`${m.number} · ${describeFee(m)}`, L + W / 2, y + 30, { width: W / 2 });
  y += 64;

  // Line items.
  const cols = [{ k: "Date", w: 70 }, { k: "Description", w: W - 70 - 100 - 45 - 60 - 70 }, { k: "Timekeeper", w: 100 }, { k: "Hours", w: 45, r: true }, { k: "Rate", w: 60, r: true }, { k: "Amount", w: 70, r: true }];
  const row = (cells: string[], opts: { head?: boolean } = {}) => {
    doc.font(opts.head ? "medium" : "regular").fontSize(opts.head ? 8.5 : 9.5);
    const h = Math.max(...cells.map((c, i) => doc.heightOfString(c, { width: cols[i].w - 8 }))) + 12;
    if (y + h > doc.page.height - 120) { doc.addPage(); y = doc.page.margins.top; }
    if (opts.head) doc.rect(L, y, W, h).fill(SOFT);
    let x = L;
    cells.forEach((c, i) => {
      doc.fillColor(opts.head ? MUTED : INK).text(c, x + 4, y + 6, { width: cols[i].w - 8, align: cols[i].r ? "right" : "left" });
      x += cols[i].w;
    });
    y += h;
    doc.moveTo(L, y).lineTo(L + W, y).lineWidth(0.5).strokeColor(LINE).stroke();
  };
  row(cols.map((c) => c.k.toUpperCase()), { head: true });
  for (const l of lines) {
    row([new Date(`${l.date}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }), l.description || "—", l.timekeeper, (l.tenths / 10).toFixed(1), formatMoney(l.rateCents), formatMoney(l.amountCents)]);
  }
  const hoursTotal = lines.reduce((n, l) => n + l.tenths, 0);
  y += 10;
  doc.font("regular").fontSize(9.5).fillColor(MUTED).text(`Total hours: ${(hoursTotal / 10).toFixed(1)}`, L, y);
  doc.font("medium").fontSize(10).fillColor(MUTED).text("Total due", L + W - 220, y, { width: 120, align: "right" });
  doc.font("bold").fontSize(16).fillColor(INK).text(formatMoney(inv.totalCents), L + W - 100, y - 4, { width: 100, align: "right" });
  y += 34;
  doc.font("regular").fontSize(9).fillColor(MUTED).text(`Payment is due by ${longDate(inv.dueOn)}. Please include ${inv.number} with your payment. Questions about this invoice: ${firm.email}.`, L, y, { width: W });

  // Footer on every page.
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    const b = doc.page.height - 44;
    doc.moveTo(L, b - 8).lineTo(L + W, b - 8).lineWidth(1.5).strokeColor(ACCENT).stroke();
    doc.font("regular").fontSize(8).fillColor(MUTED).text(`${firm.name} · ${firm.website} · ${inv.number} · Page ${i + 1} of ${range.count}`, L, b, { width: W, align: "center", lineBreak: false });
  }
  doc.end();
  return done;
}
