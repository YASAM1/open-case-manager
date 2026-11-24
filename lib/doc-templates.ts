import { AlignmentType, BorderStyle, Document, Footer, Header, HighlightColor, Packer, Paragraph, ShadingType, TextRun } from "docx";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { CASE_TYPES } from "@/lib/domain";
import { describeFee } from "@/lib/fees";
import { FIRM } from "@/lib/firm";
import { PREFERENCE_CHIP } from "@/lib/form-fields";
import { getMatterClients, personName } from "@/lib/matters";

// Document templates (F075): fill a letter from the matter's data and save it as a Word draft in Documents.
// Missing facts become [BLANKS] (highlighted) for the attorney to fill. Nothing is sent.
export const DOC_TEMPLATES = { engagement_letter: "Engagement letter" } as const;
export type DocTemplate = keyof typeof DOC_TEMPLATES;

const FONT = "Poppins";
const SIZE = 22;
const blank = (s: string) => `[${s.toUpperCase()}]`;
const longDate = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

// Text with [BLANKS] → runs, blanks highlighted.
const runs = (text: string, o: { bold?: boolean } = {}) =>
  text.split(/(\[[^\]]+\])/).filter(Boolean).map((p) => new TextRun({
    text: p, font: FONT, size: SIZE, bold: o.bold || /^\[.+\]$/.test(p), ...(/^\[.+\]$/.test(p) ? { highlight: HighlightColor.YELLOW } : {}),
  }));
const para = (text: string, o: { bold?: boolean; after?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) =>
  new Paragraph({ alignment: o.align ?? AlignmentType.JUSTIFIED, spacing: { after: o.after ?? 200, line: 300 }, children: runs(text, o) });

export function engagementLetterFacts(matterId: string) {
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m) return null;
  const clients = getMatterClients(m.id);
  const attorney = db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, m.attorneyId)).get();
  const primary = clients[0];
  return {
    matter: m,
    clientNames: clients.length ? clients.map(personName).join(" and ") : blank("client name"),
    salutation: primary ? primary.firstName : blank("client first name"),
    clientEmail: primary?.email ?? blank("client email"),
    preference: primary?.contactPreference ? PREFERENCE_CHIP[primary.contactPreference].replace("Prefers ", "") : null,
    attorney: attorney?.name ?? blank("attorney"),
    fee: m.feeType ? describeFee(m) : blank("fee arrangement"),
  };
}

export async function renderEngagementLetter(matterId: string): Promise<{ buffer: Buffer; fileName: string } | null> {
  const f = engagementLetterFacts(matterId);
  if (!f) return null;
  const m = f.matter;
  const caseType = CASE_TYPES[m.caseType];
  const t = (text: string, o: object = {}) => new TextRun({ text, font: FONT, size: SIZE, ...o });

  const body: Paragraph[] = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [t("M", { bold: true, size: 32, color: "FFFFFF", shading: { type: ShadingType.CLEAR, fill: "1A1A19", color: "auto" } }), t("  "), t(FIRM.name, { bold: true, size: 40 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 480 }, children: [t("—————", { color: "1E5B47" })] }),
    para(longDate(new Date()), { align: AlignmentType.LEFT }),
    para(f.clientNames, { align: AlignmentType.LEFT, after: 0 }),
    para(`Via email: ${f.clientEmail}`, { align: AlignmentType.LEFT }),
    new Paragraph({ spacing: { after: 200 }, children: [t("Re:  ", { bold: true }), ...runs(`Engagement of ${FIRM.name}; ${m.name} (${m.number})`, { bold: true })] }),
    para(`Dear ${f.salutation},`),
    para(`Thank you for choosing ${FIRM.name}. This letter confirms the terms on which we will represent you in your ${caseType} matter, ${m.name} (our file ${m.number}). Please read it carefully, and sign and return a copy if you agree.`),
    para("1.  Scope of the engagement", { bold: true, align: AlignmentType.LEFT, after: 100 }),
    para(`We will represent you in ${m.name}${m.description ? ` (${m.description.replace(/\.$/, "")})` : ""}. Our work does not include appeals, separate proceedings or other matters unless we agree to them in writing. ${blank("describe any exclusions")}`),
    para("2.  Who will work on your matter", { bold: true, align: AlignmentType.LEFT, after: 100 }),
    para(`${f.attorney} will be the attorney responsible for your matter. Other attorneys and paralegals at the firm may assist where that is efficient for you.`),
    para("3.  Fees and costs", { bold: true, align: AlignmentType.LEFT, after: 100 }),
    para(`Our fee arrangement is: ${f.fee}. ${m.feeType === "contingency" ? "If there is no recovery, you will owe no attorney's fee." : "We bill by the tenth of an hour and send invoices monthly; payment is due within 30 days."} Costs such as filing fees, records and expert fees are ${blank("advanced by the firm / paid by the client")}.`),
    para("4.  Communication", { bold: true, align: AlignmentType.LEFT, after: 100 }),
    para(`We will keep you informed of significant developments and respond to your questions promptly.${f.preference ? ` You told us the best way to reach you is by ${f.preference}.` : ""} Please tell us right away if your contact details change.`),
    para("5.  Ending the engagement", { bold: true, align: AlignmentType.LEFT, after: 100 }),
    para("You may end our representation at any time by telling us in writing. We may withdraw as allowed by the rules of professional conduct. When the matter ends, we will return your file on request."),
    para(`We look forward to working with you.`),
    para("Sincerely,", { align: AlignmentType.LEFT, after: 600 }),
    para(f.attorney, { align: AlignmentType.LEFT, after: 0 }),
    para(FIRM.name, { align: AlignmentType.LEFT, after: 480 }),
    para("Agreed and accepted:", { bold: true, align: AlignmentType.LEFT, after: 480 }),
    para(`______________________________     Date: ______________`, { align: AlignmentType.LEFT, after: 0 }),
    para(f.clientNames, { align: AlignmentType.LEFT }),
  ];

  const doc = new Document({
    creator: FIRM.name,
    title: `Engagement letter ${m.number}`,
    styles: { default: { document: { run: { font: FONT, size: SIZE, color: "1A1A19" } } } },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [t("DRAFT · ATTORNEY REVIEW BEFORE SENDING", { bold: true, size: 18, color: "9A5B00" })] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, border: { top: { style: BorderStyle.SINGLE, size: 18, color: "1E5B47", space: 6 } }, children: [t(`${FIRM.addressLines.join(", ")}   ·   ${FIRM.phone}   ·   ${FIRM.website}`, { size: 17, color: "6F6E69" })] })] }) },
      children: body,
    }],
  });
  return { buffer: await Packer.toBuffer(doc), fileName: `Engagement letter – ${m.number} (DRAFT).docx` };
}
