"use client";

import { Extension, getMarkRange } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Plugin, TextSelection } from "@tiptap/pm/state";
import TextAlign from "@tiptap/extension-text-align";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Poppins } from "next/font/google";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { restoreGeneratedLetter, saveLetter } from "@/lib/actions/drafts";
import { countBlanks, type LetterDoc } from "@/lib/demand-letter/doc";
import ConfirmDialog from "./ConfirmDialog";
import { btnPrimary, btnSecondary } from "./ui";

// Same typeface as the PDF/Word letters.
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "600", "700"], style: ["normal", "italic"] });

// "Signature column": a paragraph that starts halfway across the page, like the signature block.
const Indent = Extension.create({
  name: "indent",
  addGlobalAttributes() {
    return [{
      types: ["paragraph", "heading"],
      attributes: {
        indent: {
          default: 0,
          parseHTML: (el) => (el.getAttribute("data-indent") === "1" ? 1 : 0),
          renderHTML: (a) => (a.indent ? { "data-indent": "1" } : {}),
        },
      },
    }];
  },
});

// Blanks behave like form fields: clicking a highlighted [BLANK] selects all of it, and typing over a whole
// blank replaces it with plain text (no highlight, no bold).
const Blanks = Extension.create({
  name: "blanks",
  addProseMirrorPlugins() {
    return [new Plugin({
      props: {
        handleClick: (view, pos) => {
          if (!view.editable) return false;
          const type = view.state.schema.marks.highlight;
          const range = getMarkRange(view.state.doc.resolve(pos), type);
          if (!range || range.from === range.to) return false;
          view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, range.from, range.to)));
          return true;
        },
        handleTextInput: (view, from, to, text) => {
          const { highlight, bold } = view.state.schema.marks;
          if (from === to || !view.state.doc.rangeHasMark(from, to, highlight)) return false;
          const range = getMarkRange(view.state.doc.resolve(from + 1), highlight);
          if (!range || range.from !== from || range.to !== to) return false;
          const tr = view.state.tr.insertText(text, from, to);
          tr.removeMark(from, from + text.length, highlight).removeMark(from, from + text.length, bold);
          tr.setStoredMarks([]);
          view.dispatch(tr);
          return true;
        },
      },
    })];
  },
});

const extensions = [
  StarterKit.configure({ heading: { levels: [2, 3] }, code: false, codeBlock: false, blockquote: false, horizontalRule: false, strike: false, link: false }),
  TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right", "justify"] }),
  Highlight,
  Table.configure({ resizable: false }),
  TableRow, TableHeader, TableCell,
  Indent,
  Blanks,
];

type FirmInfo = { name: string; addressLines: readonly string[]; phone: string; website: string };

// The demand letter as a page you can edit like a Word document. Read-only until "Edit letter";
// the letterhead, footer and draft banner are fixed and come from the firm and the approval status.
export default function LetterEditor({
  draftId, doc, banner, firm, canEdit, edited, lockedReason,
}: {
  draftId: string;
  doc: LetterDoc;
  banner: string | null;
  firm: FirmInfo;
  canEdit: boolean;
  edited: boolean;
  lockedReason?: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const baseline = useRef("");

  const editor = useEditor({
    extensions,
    content: doc,
    editable: false,
    immediatelyRender: false,
    onCreate: ({ editor: e }) => { baseline.current = JSON.stringify(e.getJSON()); },
    editorProps: { attributes: { "aria-label": "Demand letter", class: "letter-body" } },
  });
  const live = useEditorState({
    editor,
    selector: ({ editor: e }) => e
      ? { dirty: JSON.stringify(e.getJSON()) !== baseline.current, blanks: countBlanks(e.getJSON() as LetterDoc) }
      : { dirty: false, blanks: countBlanks(doc) },
  }) ?? { dirty: false, blanks: countBlanks(doc) };

  const begin = () => { if (!editor) return; editor.setEditable(true); setEditing(true); editor.commands.focus("start"); };
  const stop = () => { editor?.setEditable(false); setEditing(false); };
  const cancel = () => { if (!editor) return; editor.commands.setContent(doc); baseline.current = JSON.stringify(editor.getJSON()); setError(null); stop(); };
  const save = () => start(async () => {
    if (!editor) return;
    setError(null);
    const r = await saveLetter(draftId, JSON.stringify(editor.getJSON()));
    if (!r.ok) { setError(r.error); return; }
    baseline.current = JSON.stringify(editor.getJSON());
    stop();
    router.refresh();
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="sticky top-0 z-10 -mx-1 flex flex-col gap-2 bg-ground/95 px-1 py-2 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[816px] flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] leading-4 text-muted">
            {editing
              ? <><span className={live.blanks ? "text-warn" : ""}>{live.blanks} highlighted {live.blanks === 1 ? "blank" : "blanks"} left</span> · click a blank and type to replace it{live.dirty && <span className="ml-1 font-medium text-ink">· Unsaved changes</span>}</>
              : edited ? "Edited in the app · the PDF, Word and Markdown downloads use this version." : "Generated from the AI draft and the matter · edit it to fill the blanks."}
          </p>
          {editing ? (
            <div className="flex items-center gap-2">
              {edited && (
                <ConfirmDialog
                  trigger="Restore generated letter"
                  title="Restore the generated letter?"
                  body="This throws away every edit to this letter and goes back to the version generated from the AI draft and the matter. The change is recorded in the audit log."
                  confirmLabel="Restore"
                  onConfirm={async () => {
                    const r = await restoreGeneratedLetter(draftId);
                    if (!r.ok) { setError(r.error); return; }
                    stop();
                    router.refresh();
                  }}
                />
              )}
              <button type="button" className={btnSecondary} disabled={saving} onClick={cancel}>Cancel</button>
              <button type="button" className={btnPrimary} disabled={saving || !live.dirty} onClick={save}>{saving ? "Saving…" : "Save letter"}</button>
            </div>
          ) : canEdit ? (
            <button type="button" className={btnPrimary} onClick={begin} disabled={!editor}>Edit letter</button>
          ) : lockedReason ? <p className="text-[12px] leading-4 text-muted">{lockedReason}</p> : null}
        </div>
        {editing && editor && <Toolbar editor={editor} />}
        {error && <p role="alert" className="mx-auto w-full max-w-[816px] text-[12px] leading-4 text-danger">{error}</p>}
      </div>

      <article
        aria-label="Letter"
        data-letter-preview
        className={`${poppins.className} letter-doc mx-auto w-full max-w-[816px] rounded-[4px] border bg-panel px-[72px] pb-12 pt-10 shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D] ${editing ? "border-primary ring-2 ring-primary/15" : "border-line"}`}
        data-editing={editing}
      >
        {banner && <div data-draft-banner className="mb-6 rounded-[8px] bg-note px-3 py-2 text-center text-[12px] font-bold leading-4 tracking-[0.02em] text-[#9A5B00]">{banner.toUpperCase()}</div>}
        <div className="mb-10 flex select-none flex-col items-center gap-3" data-letterhead>
          <div className="flex items-center gap-3">
            <span className="flex size-[30px] items-center justify-center rounded-[7px] bg-ink font-serif text-[17px] font-semibold text-ground">M</span>
            <span className="text-[24px] font-semibold tracking-[-0.01em] text-ink">{firm.name}</span>
          </div>
          <span className="h-px w-32 bg-primary" />
        </div>
        {editor ? <EditorContent editor={editor} /> : <div className="h-[600px]" aria-busy="true" />}
        <div className="mt-12 select-none border-t-2 border-primary pt-2 text-center text-[12px] leading-5 text-muted">
          {firm.addressLines.join(", ")} · {firm.phone} · {firm.website}
        </div>
      </article>
    </div>
  );
}

// ── Toolbar ───────────────────────────────────────────────────────────────────────────────────
function Btn({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // keep the text selection in the editor
      onClick={onClick}
      className={`flex h-7 min-w-7 items-center justify-center rounded-[6px] px-[6px] text-[13px] leading-none text-body hover:bg-hover disabled:opacity-40 ${active ? "bg-primary-soft text-ink ring-1 ring-primary/30" : ""}`}
    >
      {children}
    </button>
  );
}
const Sep = () => <span className="mx-1 h-5 w-px bg-line" aria-hidden />;
const AlignIcon = ({ rows }: { rows: [number, number][] }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>{rows.map(([x, w], i) => <rect key={i} x={x} y={2 + i * 3.2} width={w} height="1.4" rx="0.7" fill="currentColor" />)}</svg>
);

function Toolbar({ editor }: { editor: Editor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), mark: e.isActive("highlight"),
      h2: e.isActive("heading", { level: 2 }), h3: e.isActive("heading", { level: 3 }),
      left: e.isActive({ textAlign: "left" }), center: e.isActive({ textAlign: "center" }), right: e.isActive({ textAlign: "right" }), justify: e.isActive({ textAlign: "justify" }),
      bullets: e.isActive("bulletList"), numbers: e.isActive("orderedList"),
      indent: e.isActive("paragraph", { indent: 1 }) || e.isActive("heading", { indent: 1 }),
      table: e.isActive("table"),
      undo: e.can().undo(), redo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();
  const style = s.h2 ? "h2" : s.h3 ? "h3" : "p";
  const setIndent = (v: 0 | 1) => c().updateAttributes("paragraph", { indent: v }).updateAttributes("heading", { indent: v }).run();

  return (
    <div role="toolbar" aria-label="Formatting" className="mx-auto flex w-full max-w-[816px] flex-wrap items-center gap-[2px] rounded-[8px] border border-line bg-panel px-2 py-1 shadow-[0_1px_2px_#1A1A190A]">
      <Btn label="Undo" disabled={!s.undo} onClick={() => c().undo().run()}>↶</Btn>
      <Btn label="Redo" disabled={!s.redo} onClick={() => c().redo().run()}>↷</Btn>
      <Sep />
      <select
        aria-label="Text style"
        value={style}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "p") c().setParagraph().run(); else c().setHeading({ level: v === "h2" ? 2 : 3 }).run();
        }}
        className="h-7 rounded-[6px] border border-line bg-panel px-2 text-[12.5px] text-body"
      >
        <option value="p">Body text</option>
        <option value="h2">Section heading</option>
        <option value="h3">Numbered heading</option>
      </select>
      <Sep />
      <Btn label="Bold" active={s.bold} onClick={() => c().toggleBold().run()}><b>B</b></Btn>
      <Btn label="Italic" active={s.italic} onClick={() => c().toggleItalic().run()}><i className="font-serif">I</i></Btn>
      <Btn label="Underline" active={s.underline} onClick={() => c().toggleUnderline().run()}><span className="underline">U</span></Btn>
      <Btn label={s.mark ? "Remove blank highlight" : "Highlight as a blank"} active={s.mark} onClick={() => c().toggleHighlight().run()}>
        <span className="rounded-[2px] bg-note px-[3px] font-semibold text-[#9A5B00]">A</span>
      </Btn>
      <Sep />
      <Btn label="Align left" active={s.left} onClick={() => c().setTextAlign("left").run()}><AlignIcon rows={[[1, 12], [1, 8], [1, 11], [1, 7]]} /></Btn>
      <Btn label="Center" active={s.center} onClick={() => c().setTextAlign("center").run()}><AlignIcon rows={[[1, 12], [3, 8], [1.5, 11], [3.5, 7]]} /></Btn>
      <Btn label="Align right" active={s.right} onClick={() => c().setTextAlign("right").run()}><AlignIcon rows={[[1, 12], [5, 8], [2, 11], [6, 7]]} /></Btn>
      <Btn label="Justify" active={s.justify} onClick={() => c().setTextAlign("justify").run()}><AlignIcon rows={[[1, 12], [1, 12], [1, 12], [1, 7]]} /></Btn>
      <Sep />
      <Btn label="Bulleted list" active={s.bullets} onClick={() => c().toggleBulletList().run()}>•≡</Btn>
      <Btn label="Numbered list" active={s.numbers} onClick={() => c().toggleOrderedList().run()}>1≡</Btn>
      <Btn label={s.indent ? "Move out of the signature column" : "Move to the signature column"} active={s.indent} onClick={() => setIndent(s.indent ? 0 : 1)}>⇥</Btn>
      <Sep />
      {s.table ? (
        <>
          <Btn label="Add row below" onClick={() => c().addRowAfter().run()}>+ Row</Btn>
          <Btn label="Delete row" onClick={() => c().deleteRow().run()}>− Row</Btn>
          <Btn label="Add column" onClick={() => c().addColumnAfter().run()}>+ Col</Btn>
          <Btn label="Delete column" onClick={() => c().deleteColumn().run()}>− Col</Btn>
          <Btn label="Delete table" onClick={() => c().deleteTable().run()}>✕ Table</Btn>
        </>
      ) : (
        <Btn label="Insert table" onClick={() => c().insertTable({ rows: 3, cols: 4, withHeaderRow: true }).run()}>⊞ Table</Btn>
      )}
    </div>
  );
}
