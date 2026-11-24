import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { DraftContent } from "@/lib/ai/steps";
import { FIRM } from "@/lib/firm";
import { formatMoney } from "@/lib/format";
import { getMatterClients, getMatterPeople, personName } from "@/lib/matters";

// One structured letter, rendered by both the PDF and DOCX writers. Text in [BRACKETS] is a blank
// the attorney must fill; both writers highlight it. Layout follows the firm's reference demand letter.
export type LetterBlock =
  | { type: "heading"; text: string } // centered, bold, underlined
  | { type: "numbered"; n: number; text: string } // "1.  Medical Expenses", bold, underlined
  | { type: "paragraph"; text: string; boldSpans?: string[] }
  | { type: "bullets"; items: string[] }
  | { type: "table"; columns: string[]; rows: string[][]; totalLabel?: string; total?: string; note?: string };

export type DemandLetter = {
  draftBanner: string | null;
  firm: typeof FIRM;
  date: string;
  delivery: string[]; // bold italic lines: "VIA EMAIL: …"
  recipient: string[];
  confidentiality: string;
  re: { bold: string; rest: string };
  salutation: string;
  blocks: LetterBlock[];
  signature: { closing: string; firm: string; attorney: string; lines: string[]; role: string };
  fileBase: string;
};

const blank = (what: string) => `[${what.toUpperCase()}]`;
const longDate = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

// Section headings from the AI outline that read as damages become numbered headings, like the reference.
const DAMAGES = /(specials|expenses|bills|wage|pain|suffering|impairment|economic|other damages)/i;
// Outline sections the letter frame already covers, or internal notes that must never go to the insurer.
const SKIP = /^(header|addressee|introduction|representation|(attorney )?note|damages summary|demand|response deadline|closing)/i;

export function buildDemandLetter(draftId: string): DemandLetter | null {
  const d = db.select().from(schema.aiDraft).where(eq(schema.aiDraft.id, draftId)).get();
  if (!d || !d.content || d.kind !== "demand_outline") return null;
  const content = JSON.parse(d.content) as DraftContent;
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, d.matterId)).get();
  if (!m) return null;

  const clients = getMatterClients(m.id);
  const client = clients[0] ? personName(clients[0]) : blank("client name");
  const people = getMatterPeople(m.id);
  const adjuster = people.find((p) => p.role === "insurance_adjuster");
  const opposing = people.find((p) => p.role === "opposing_party");
  const insured = opposing ? (opposing.organization || personName(opposing)) : blank("your insured");
  const insurer = adjuster?.organization || blank("insurance company");
  const attorney = db.select().from(schema.user).where(eq(schema.user.id, m.attorneyId)).get();
  const latestDemand = db.select().from(schema.negotiationEntry)
    .where(and(eq(schema.negotiationEntry.matterId, m.id), eq(schema.negotiationEntry.kind, "demand")))
    .orderBy(desc(schema.negotiationEntry.date), desc(schema.negotiationEntry.createdAt)).get();

  const incident = m.incidentDate ? longDate(new Date(`${m.incidentDate}T00:00:00`)) : blank("date of incident");
  const amount = latestDemand ? formatMoney(latestDemand.amountCents) : blank("demand amount");

  const blocks: LetterBlock[] = [
    {
      type: "paragraph",
      text: `As you know, this firm represents ${client} with regard to the injuries and damages sustained in an incident with your insured, ${insured}, on ${incident}. The purpose of this letter is to offer your insured the opportunity to resolve this claim within the available policy limits. We understand the available insurance coverage to be ${blank("policy number and limits")}.`,
    },
  ];
  let n = 0;
  let tableAdded = false;
  for (const s of content.sections) {
    if (SKIP.test(s.heading.trim())) continue;
    const isDamages = DAMAGES.test(s.heading) && !/injur|treatment/i.test(s.heading);
    if (isDamages) blocks.push({ type: "numbered", n: ++n, text: s.heading });
    else blocks.push({ type: "heading", text: s.heading.toUpperCase() });
    blocks.push({ type: "paragraph", text: s.detail });
    if (!tableAdded && isDamages && /medical|specials|bills|expenses/i.test(s.heading)) {
      tableAdded = true;
      blocks.push({
        type: "table",
        columns: ["Provider", "Paid Amount", "Balance Amount", "Total Damages"],
        rows: [[blank("provider"), blank("paid"), blank("balance"), blank("total")], [blank("provider"), blank("paid"), blank("balance"), blank("total")]],
        totalLabel: "Total Past Medical Expenses",
        total: blank("total"),
        note: "*see medical and billing records included with this demand",
      });
    }
  }
  blocks.push({ type: "heading", text: "DEMAND" });
  blocks.push({
    type: "paragraph",
    text: `This letter is an offer of settlement. Our client, ${client}, will release ${insured} in exchange for payment of ${amount} of the available policy limits of ${insurer} (${blank("claim or policy number")}). This offer includes a full release of all liens that attach to this claim and indemnity for any subrogation interest that affects this claim. This offer is time sensitive and will expire by its own terms at 5:00 P.M. on ${blank("deadline date")}. Time is of the essence.`,
    boldSpans: [amount, `5:00 P.M. on ${blank("deadline date")}`],
  });

  return {
    draftBanner: d.status === "approved" ? null : "DRAFT · needs attorney review before sending",
    firm: FIRM,
    date: longDate(new Date()),
    delivery: adjuster?.email ? [`VIA EMAIL: ${adjuster.email}`] : [`VIA EMAIL: ${blank("adjuster email")}`],
    recipient: [
      adjuster ? personName(adjuster).toUpperCase() : blank("adjuster name"),
      insurer,
      blank("street address"),
      blank("city, state zip"),
    ],
    confidentiality: "SETTLEMENT DEMAND; CONFIDENTIAL SETTLEMENT COMMUNICATION, NOT ADMISSIBLE INTO EVIDENCE PURSUANT TO RULE 408",
    re: { bold: "Settlement Demand;", rest: ` Our client: ${client}; Your insured: ${insured}; Date of incident: ${incident}; Claim No. ${blank("claim number")}` },
    salutation: adjuster ? `Dear ${personName(adjuster)}, and all decision makers for ${insurer},` : `Dear ${blank("adjuster name")},`,
    blocks,
    signature: {
      closing: "Respectfully submitted,",
      firm: FIRM.name.toUpperCase(),
      attorney: attorney?.name ?? blank("attorney"),
      lines: [`State Bar No. ${blank("bar number")}`, ...FIRM.addressLines, `Phone: ${FIRM.phone}`, `Email: ${FIRM.email}`],
      role: `ATTORNEYS FOR ${client.toUpperCase()}`,
    },
    fileBase: `${m.number} Demand Letter${d.status === "approved" ? "" : " (DRAFT)"}`,
  };
}

// Split text into plain / blank / bold runs for both writers.
export function runs(text: string, boldSpans: string[] = []): { text: string; blank: boolean; bold: boolean }[] {
  const out: { text: string; blank: boolean; bold: boolean }[] = [];
  const boldRe = boldSpans.length ? new RegExp(`(${boldSpans.map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`) : null;
  for (const part of boldRe ? text.split(boldRe) : [text]) {
    if (!part) continue;
    const bold = !!boldRe && boldSpans.includes(part);
    for (const piece of part.split(/(\[[^\]]+\])/)) {
      if (piece) out.push({ text: piece, blank: /^\[[^\]]+\]$/.test(piece), bold });
    }
  }
  return out;
}

