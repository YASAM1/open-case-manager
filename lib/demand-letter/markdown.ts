import { has, type Block, type Inline, type LetterDoc } from "./doc";
import type { LetterMeta } from "./load";

// Markdown download: the same letter document as the PDF and Word files, as plain Markdown text.
// Highlighted blanks become `[BLANK]` code spans so they stand out in any Markdown viewer.
const esc = (s: string) => s.replace(/([\\`*_{}[\]<>#|~])/g, "\\$1");

function inline(content: Inline[] = []): string {
  return content.map((n) => {
    if (n.type === "hardBreak") return "  \n";
    if (has(n, "highlight")) return `\`${n.text.trim()}\``;
    const lead = n.text.match(/^\s*/)![0], trail = n.text.match(/\s*$/)![0], core = n.text.trim();
    if (!core) return n.text;
    let t = esc(core);
    if (has(n, "italic")) t = `*${t}*`;
    if (has(n, "bold")) t = `**${t}**`;
    return `${lead}${t}${trail}`;
  }).join("");
}

function block(b: Block): string {
  switch (b.type) {
    case "paragraph": return b.attrs?.indent ? inline(b.content).split("\n").map((l) => `> ${l}`).join("\n") : inline(b.content);
    case "heading": return `${b.attrs.level === 2 ? "##" : "###"} ${inline(b.content).replace(/\s*\n\s*/g, " ")}`;
    case "bulletList": case "orderedList":
      return b.content.map((li, i) => `${b.type === "orderedList" ? `${(b.attrs?.start ?? 1) + i}.` : "-"} ${li.content.map((p) => inline(p.content)).join(" ")}`).join("\n");
    case "table": {
      const rows = b.content.map((r) => r.content.flatMap((c) => [c.content.map((p) => inline(p.content)).join(" ").replace(/\|/g, "\\|"), ...Array((c.attrs?.colspan ?? 1) - 1).fill("")]));
      const n = Math.max(...rows.map((r) => r.length));
      const line = (r: string[]) => `| ${[...r, ...Array(n - r.length).fill("")].join(" | ")} |`;
      return [line(rows[0]), `| ${Array(n).fill("---").join(" | ")} |`, ...rows.slice(1).map(line)].join("\n");
    }
  }
}

export function renderLetterMarkdown(meta: LetterMeta, letter: LetterDoc): string {
  // Consecutive signature-column paragraphs join into one quoted block.
  const chunks: string[] = [];
  let prevSig = false;
  for (const b of letter.content) {
    const sig = b.type === "paragraph" && !!b.attrs?.indent;
    if (sig && prevSig) chunks[chunks.length - 1] += `\n>\n${block(b)}`;
    else chunks.push(block(b));
    prevSig = sig;
  }
  return [
    ...(meta.draftBanner ? [`> **${esc(meta.draftBanner.toUpperCase())}**`, ""] : []),
    `# ${esc(meta.firm.name)}`,
    "",
    chunks.join("\n\n"),
    "",
    "---",
    "",
    `*${esc(`${meta.firm.addressLines.join(", ")} · ${meta.firm.phone} · ${meta.firm.website}`)}*`,
    "",
  ].join("\n");
}
