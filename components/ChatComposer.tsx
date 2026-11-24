"use client";

// Paper chat composer. Answering follow-up questions is F083.
export default function ChatComposer({ chatId }: { chatId: string }) {
  return (
    <div className="flex shrink-0 justify-center px-14 pb-5 pt-3" data-chat={chatId}>
      <form className="flex w-[720px] max-w-full items-center gap-[10px] rounded-[14px] border border-input bg-panel py-[10px] pl-4 pr-[10px] shadow-[0_6px_20px_#1A1A190D]">
        <input name="text" aria-label="Reply" placeholder="Reply, or ask for changes to the draft…" disabled className="grow bg-transparent text-[16px] leading-[18px] text-ink outline-none placeholder:text-faint" />
        <button type="submit" disabled aria-label="Send" className="flex size-[30px] shrink-0 items-center justify-center rounded-[9px] bg-primary opacity-60">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden><path d="M6 10V2M2.5 5.5L6 2l3.5 3.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </form>
    </div>
  );
}
