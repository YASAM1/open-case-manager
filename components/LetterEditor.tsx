"use client";

import { Poppins } from "next/font/google";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { restoreGeneratedLetter, saveLetter } from "@/lib/actions/drafts";
import ConfirmDialog from "./ConfirmDialog";
import LetterMarkdown from "./LetterMarkdown";
import { btnPrimary, btnSecondary } from "./ui";

// Same typeface as the PDF/Word letters.
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "600", "700"], style: ["normal", "italic"] });
const countBlanks = (md: string) => (md.match(/`\[[^\]]+\]`/g) ?? []).length;

const sheet = `${poppins.className} mx-auto w-full max-w-[816px] rounded-[4px] border border-line bg-panel shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D] [&_hr+p]:text-center [&_hr+p]:text-[12px] [&_hr+p]:leading-5 [&_hr+p]:text-muted`;

// The demand letter on a page-shaped sheet, with an "Edit letter" mode: Markdown on the left, live letter on the right.
export default function LetterEditor({
  draftId, markdown, banner, canEdit, edited, lockedReason,
}: {
  draftId: string;
  markdown: string; // the letter body, without the draft banner
  banner: string; // draft banner Markdown ("" once approved)
  canEdit: boolean;
  edited: boolean;
  lockedReason?: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(markdown);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const dirty = text !== markdown;

  const save = () => start(async () => {
    setError(null);
    const r = await saveLetter(draftId, text);
    if (!r.ok) { setError(r.error); return; }
    setEditing(false);
    router.refresh();
  });

  if (!editing) {
    return (
      <div className="flex flex-col gap-3">
        <div className="mx-auto flex w-full max-w-[816px] items-center justify-between gap-3">
          <p className="text-[12px] leading-4 text-muted">
            {edited ? "Edited in the app · the PDF, Word and Markdown downloads use this version." : "Generated from the AI draft and the matter · edit it to fill the blanks."}
          </p>
          {canEdit
            ? <button type="button" className={btnPrimary} onClick={() => { setText(markdown); setEditing(true); }}>Edit letter</button>
            : lockedReason && <p className="text-[12px] leading-4 text-muted">{lockedReason}</p>}
        </div>
        <article aria-label="Letter preview" data-letter-preview className={`${sheet} px-[72px] pb-16 pt-14`}>
          <LetterMarkdown markdown={banner + markdown} />
        </article>
      </div>
    );
  }

  const blanks = countBlanks(text);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12px] leading-4 text-muted">
          <span className={blanks ? "text-warn" : ""}>{blanks} {blanks === 1 ? "blank" : "blanks"} left</span>
          {" · "}Replace each <code className="rounded-[3px] bg-note px-1 text-[#9A5B00]">`[BLANK]`</code> with the real detail.
          {" "}<span className="font-mono">##</span> heading · <span className="font-mono">### 1.</span> numbered heading · <span className="font-mono">**bold**</span>
          {dirty && <span className="ml-2 font-medium text-ink">· Unsaved changes</span>}
        </p>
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
                setEditing(false);
                router.refresh();
              }}
            />
          )}
          <button type="button" className={btnSecondary} disabled={saving} onClick={() => { setText(markdown); setError(null); setEditing(false); }}>Cancel</button>
          <button type="button" className={btnPrimary} disabled={saving || !dirty} onClick={save}>{saving ? "Saving…" : "Save letter"}</button>
        </div>
      </div>
      {error && <p role="alert" className="text-[12px] leading-4 text-danger">{error}</p>}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <label className="flex flex-col gap-[6px]">
          <span className="text-[12px] font-medium leading-4 text-body">Letter (Markdown)</span>
          <textarea
            aria-label="Letter Markdown"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck
            maxLength={60000}
            className="min-h-[70vh] w-full resize-y rounded-[8px] border border-input bg-panel p-4 font-mono text-[12.5px] leading-[1.7] text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </label>
        <div className="flex flex-col gap-[6px]">
          <span className="text-[12px] font-medium leading-4 text-body">Live preview</span>
          <article aria-label="Live letter preview" data-letter-preview className={`${sheet} max-h-[calc(70vh+40px)] overflow-y-auto px-10 pb-10 pt-8`}>
            <LetterMarkdown markdown={banner + text} />
          </article>
        </div>
      </div>
    </div>
  );
}
