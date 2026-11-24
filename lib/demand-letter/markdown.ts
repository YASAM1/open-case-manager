import { runs, type DemandLetter, type LetterBlock } from "./model";

// Markdown writer: same letter model as the PDF and DOCX. Conventions the in-app preview styles:
//   # = letterhead · #### = confidentiality heading · ## = centered section heading · ### = numbered damages heading
//   `[BLANK]` = a blank to fill (highlighted) · > block = signature (right half)
const esc = (s: string) => s.replace(/([\\`*_{}[\]<>#|~])/g, "\\$1");

function inline(text: string, bold: string[] = []) {
  // Consecutive bold runs (which may include a `[BLANK]`) share one **…** so the whole phrase stays bold.
  const groups: { bold: boolean; md: string }[] = [];
  for (const p of runs(text, bold)) {
    const md = p.blank ? `\`${p.text}\`` : esc(p.text);
    const last = groups[groups.length - 1];
    if (last && last.bold === p.bold) last.md += md; else groups.push({ bold: p.bold, md });
  }
  return groups.map((g) => {
    if (!g.bold) return g.md;
    const lead = g.md.match(/^\s*/)![0], trail = g.md.match(/\s*$/)![0];
    return `${lead}**${g.md.trim()}**${trail}`;
  }).join("");
}

function block(b: LetterBlock): string {
  switch (b.type) {
    case "heading": return `## ${esc(b.text.replace(/:$/, ""))}`;
    case "numbered": return `### ${b.n}. ${esc(b.text)}`;
    case "paragraph": return inline(b.text, b.boldSpans);
    case "bullets": return b.items.map((i) => `- ${inline(i)}`).join("\n");
    case "table": {
      const row = (cells: string[]) => `| ${cells.map((c) => inline(c)).join(" | ")} |`;
      return [
        row(b.columns),
        `| --- | ${b.columns.slice(1).map(() => "---:").join(" | ")} |`,
        ...b.rows.map(row),
        ...(b.totalLabel || b.total ? [`| **${esc(b.totalLabel ?? "")}** | ${b.columns.slice(2).map(() => " |").join("")} **${inline(b.total ?? "")}** |`] : []),
        ...(b.note ? ["", `*${esc(b.note)}*`] : []),
      ].join("\n");
    }
  }
}

export const draftBannerMarkdown = (banner: string | null) => (banner ? `> **${esc(banner.toUpperCase())}**\n\n` : "");

// The letter body (no draft banner): what the in-app editor edits and saves.
export function renderDemandMarkdown(l: DemandLetter, { banner = true }: { banner?: boolean } = {}): string {
  const br = (lines: string[]) => lines.map((x) => inline(x)).join("  \n");
  return [
    ...(banner && l.draftBanner ? [`> **${esc(l.draftBanner.toUpperCase())}**`, ""] : []),
    `# ${esc(l.firm.name)}`,
    "",
    esc(l.date),
    "",
    [...l.delivery.map((d) => { const [label, ...rest] = d.split(":"); return `***${esc(label)}:*** ${inline(rest.join(":").trim())}`; }), ...l.recipient.map((r) => inline(r))].join("  \n"),
    "",
    `#### ${esc(l.confidentiality)}`,
    "",
    `**Re:** ${inline(`${l.re.bold}${l.re.rest}`, [l.re.bold])}`,
    "",
    inline(l.salutation),
    "",
    ...l.blocks.flatMap((b) => [block(b), ""]),
    `> ${esc(l.signature.closing)}  \n> **${esc(l.signature.firm)}**  \n> */s/ ${esc(l.signature.attorney)}*  \n> ${esc(l.signature.attorney)}  \n> ${br(l.signature.lines).split("  \n").join("  \n> ")}  \n>  \n> **${esc(l.signature.role)}**`,
    "",
    "---",
    "",
    `*${esc(`${l.firm.addressLines.join(", ")} · ${l.firm.phone} · ${l.firm.website}`)}*`,
    "",
  ].join("\n");
}
