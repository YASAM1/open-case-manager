"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { quickSearch } from "@/lib/actions/search";
import type { SearchGroups, SearchHit } from "@/lib/search";
import { SearchIcon } from "./icons";

const GROUPS: [keyof SearchGroups, string][] = [["matters", "Matters"], ["leads", "Leads"], ["people", "People"]];

// F076: the top search (sidebar icon or ⌘K / Ctrl+K). Results grouped by type; Enter opens the full results page.
export default function SearchDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<SearchGroups | null>(null);
  const [loading, setLoading] = useState(false);

  const open = () => { ref.current?.showModal(); setTimeout(() => input.current?.focus(), 0); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (q.trim().length < 2) { setRes(null); return; }
    setLoading(true);
    const t = setTimeout(async () => { setRes(await quickSearch(q)); setLoading(false); }, 200);
    return () => clearTimeout(t);
  }, [q]);

  const total = res ? res.matters.length + res.leads.length + res.people.length : 0;
  const go = (h: SearchHit) => { ref.current?.close(); router.push(h.href); };

  return (
    <>
      <button type="button" aria-label="Search (⌘K)" title="Search (⌘K)" onClick={open} className="-m-[2px] flex size-5 shrink-0 items-center justify-center rounded-[5px] hover:bg-nav-active">
        <SearchIcon />
      </button>
      <dialog
        ref={ref}
        aria-label="Search"
        onClose={() => { setQ(""); setRes(null); }}
        className="mx-auto mt-[12vh] w-[620px] max-w-[calc(100vw-32px)] rounded-[12px] border border-line bg-panel p-0 text-ink shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D] backdrop:bg-ink/20"
      >
        <form
          onSubmit={(e) => { e.preventDefault(); if (q.trim()) { ref.current?.close(); router.push(`/search?q=${encodeURIComponent(q.trim())}`); } }}
          className="flex items-center gap-2 border-b border-line px-4"
        >
          <SearchIcon />
          <input
            ref={input}
            role="combobox"
            aria-expanded={!!res}
            aria-controls="search-results"
            aria-label="Search matters, leads and people"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search names, or ask in plain English…"
            className="h-12 grow bg-transparent text-[15px] outline-none placeholder:text-faint"
          />
          <kbd className="rounded-[5px] border border-line px-[6px] py-px font-mono text-[11px] text-muted">Esc</kbd>
        </form>
        <div id="search-results" className="max-h-[60vh] overflow-y-auto">
          {!res ? (
            <p className="px-4 py-5 text-[13px] text-muted">Type a name, phone number, email or words from a note — or a question like “PI matters in Demand with overdue tasks”, then press Enter.</p>
          ) : total === 0 ? (
            <p className="px-4 py-5 text-[13px] text-muted">{loading ? "Searching…" : `No matches for “${q.trim()}”.`}</p>
          ) : (
            GROUPS.filter(([k]) => res[k].length).map(([k, label]) => (
              <section key={k} aria-label={label} className="border-b border-line-soft py-2 last:border-0">
                <h3 className="px-4 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">{label}</h3>
                <ul>
                  {res[k].map((h) => (
                    <li key={`${h.type}-${h.id}`}>
                      <Link href={h.href} onClick={(e) => { e.preventDefault(); go(h); }} data-search-hit={h.type} className="flex flex-col gap-[2px] px-4 py-2 hover:bg-ground focus:bg-ground focus:outline-none">
                        <span className="text-[14px] leading-[18px] text-ink">{h.title}</span>
                        <span className="text-[12px] leading-4 text-muted">{h.sub}</span>
                        {h.snippet && <span data-snippet className="text-[12px] leading-4 text-body">{h.snippet}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </dialog>
    </>
  );
}
