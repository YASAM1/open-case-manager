"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

// Paper top-bar "Chats ⌘J": every saved chat, newest first (F084).
export default function ChatsButton({ chats }: { chats: { id: string; title: string; when: string }[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") { e.preventDefault(); ref.current?.showModal(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className="flex h-7 items-center gap-[6px] rounded-[7px] bg-ink px-[10px]">
        <span className="text-[12px] font-medium leading-4 text-panel">Chats</span>
        <span className="font-mono text-[11px] leading-[14px] text-[#A3A29D]">⌘J</span>
      </button>
      <dialog ref={ref} aria-labelledby="chats-title" className="mx-auto mt-[12vh] w-[520px] max-w-[calc(100vw-32px)] rounded-[12px] border border-line bg-panel p-0 text-ink shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D] backdrop:bg-ink/20">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 id="chats-title" className="text-[14px] font-semibold leading-[18px]">Chats</h2>
          <Link href="/" onClick={() => ref.current?.close()} className="text-[13px] text-primary hover:underline">New chat</Link>
        </div>
        {chats.length === 0 ? <p className="px-4 py-5 text-[13px] text-muted">No chats yet. Ask something on Home.</p> : (
          <ul className="max-h-[60vh] overflow-y-auto py-1">
            {chats.map((c) => (
              <li key={c.id}>
                <Link href={`/chat/${c.id}`} onClick={() => ref.current?.close()} data-chat-link className="flex items-center gap-3 px-4 py-2 hover:bg-ground">
                  <span className="min-w-0 grow truncate text-[14px] text-ink">{c.title}</span>
                  <span className="shrink-0 font-mono text-[11px] text-faint">{c.when}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end border-t border-line px-4 py-2"><button type="button" onClick={() => ref.current?.close()} className="text-[13px] text-muted hover:text-ink">Close</button></div>
      </dialog>
    </>
  );
}
