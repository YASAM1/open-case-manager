import type { ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Renders the demand-letter Markdown as a letter sheet. Raw HTML in the Markdown is never rendered
// (react-markdown's default), so AI-written text can't inject markup.
type HastNode = { type: string; value?: string; children?: HastNode[] };
const textOf = (n?: HastNode): string => (!n ? "" : n.type === "text" ? n.value ?? "" : (n.children ?? []).map(textOf).join(""));

const components: Components = {
  h1: ({ children }) => (
    <div className="mb-10 flex flex-col items-center gap-3" data-letterhead>
      <div className="flex items-center gap-3">
        <span className="flex size-[30px] items-center justify-center rounded-[7px] bg-ink font-serif text-[17px] font-semibold text-ground">M</span>
        <span className="text-[24px] font-semibold tracking-[-0.01em] text-ink">{children}</span>
      </div>
      <span className="h-px w-32 bg-primary" />
    </div>
  ),
  h4: ({ children }) => <p className="mx-8 my-6 text-center text-[14px] font-bold uppercase leading-[24px] text-ink">{children}</p>,
  h2: ({ children }) => <h2 className="mb-3 mt-8 text-center text-[14.5px] font-bold uppercase text-ink underline underline-offset-4">{children}</h2>,
  h3: ({ children }) => {
    const [n, ...rest] = String(Array.isArray(children) ? children.join("") : children).split(/(?<=^\d+\.) /);
    return (
      <h3 className="mb-3 mt-8 flex gap-6 text-[14.5px] font-bold text-ink">
        <span className="w-6 shrink-0">{n}</span><span className="underline underline-offset-4">{rest.join(" ")}</span>
      </h3>
    );
  },
  p: ({ children }) => <p className="mb-4 text-justify text-[14.5px] leading-[1.85] text-ink">{children}</p>,
  code: ({ children }) => <mark data-blank className="rounded-[3px] bg-note px-[3px] font-semibold text-[#9A5B00]">{children}</mark>,
  strong: ({ children }) => <strong className="font-bold">{children}</strong>,
  ul: ({ children }) => <ul className="mb-4 ml-10 list-disc text-[14.5px] leading-[1.85]">{children}</ul>,
  table: ({ children }) => <table className="mb-2 mt-2 w-full border-collapse text-[13.5px]">{children}</table>,
  th: ({ children, style }) => <th style={style} className="border border-ink bg-[#D9D9D9] px-3 py-2 text-left font-bold">{children}</th>,
  td: ({ children, style }) => <td style={style} className="border border-ink px-3 py-2">{children}</td>,
  hr: () => <hr className="mb-2 mt-12 h-[2px] border-0 bg-primary" />,
  em: ({ children }) => <em className="italic">{children}</em>,
  blockquote: ({ children, node }) => {
    const text = textOf(node as unknown as HastNode);
    if (/^\s*DRAFT ·/.test(text)) {
      return <div data-draft-banner className="mb-6 rounded-[8px] bg-note px-3 py-2 text-center text-[12px] font-bold tracking-[0.02em] text-[#9A5B00] [&_p]:mb-0 [&_p]:text-center [&_p]:text-[12px] [&_p]:leading-4">{children}</div>;
    }
    return <div data-signature className="ml-[50%] mt-10 [&_p]:text-left [&_p]:leading-[1.7]">{children as ReactNode}</div>;
  },
};

export default function LetterMarkdown({ markdown }: { markdown: string }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{markdown}</ReactMarkdown>;
}
