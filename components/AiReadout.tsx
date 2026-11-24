// F116: the AI's read-out of untrusted text (synced email, web form). Display only; nothing acts on it.
export default function AiReadout({ summary, flagged, note }: { summary: string | null; flagged: boolean; note: string | null }) {
  return (
    <div className="mt-1 flex flex-col gap-1" data-ai-readout data-flagged={flagged}>
      {summary && (
        <p className="text-[12.5px] leading-[18px] text-body">
          <span className="mr-1 rounded-[4px] bg-[#EEEBF5] px-[5px] py-px text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#5B4A8A]">AI summary</span>
          {summary}
        </p>
      )}
      {!summary && <p className="text-[12px] leading-4 text-muted">AI summary not available yet (the AI service couldn't be reached); it will be added on the next Sync.</p>}
      {flagged && (
        <p role="note" className="flex items-start gap-2 rounded-[8px] bg-note px-[10px] py-[6px] text-[12px] leading-4 text-[#7A4A00]">
          <span className="mt-[5px] size-[6px] shrink-0 rounded-full bg-warn" aria-hidden />
          <span>
            <strong className="font-semibold">Contains instructions aimed at the AI. They were ignored.</strong>
            {note && <> Flagged text: “{note.replace(/[.\s]+$/, "")}.”</>} No status, export or email was triggered by this message.
          </span>
        </p>
      )}
    </div>
  );
}
