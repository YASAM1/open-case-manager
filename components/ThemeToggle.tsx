"use client";

import { useEffect, useState, useTransition } from "react";
import { setTheme } from "@/lib/actions/preferences";

type Theme = "light" | "dark";

// F096: Paper top-bar sun / moon switch. Switches at once, then saves the choice to the person's account.
export default function ThemeToggle() {
  const [theme, setLocal] = useState<Theme>("light");
  const [, start] = useTransition();
  useEffect(() => { setLocal(document.documentElement.dataset.theme === "dark" ? "dark" : "light"); }, []);
  const choose = (t: Theme) => {
    if (t === theme) return;
    document.documentElement.dataset.theme = t;
    setLocal(t);
    start(async () => { await setTheme(t); });
  };
  const btn = (t: Theme) =>
    `flex h-[22px] w-6 shrink-0 items-center justify-center rounded-[5px] ${theme === t ? "bg-ground text-ink" : "text-muted hover:text-ink"}`;
  return (
    <div role="group" aria-label="Theme" className="flex h-7 shrink-0 items-center gap-[2px] rounded-[7px] border border-line p-[2px]">
      <button type="button" aria-label="Light mode" aria-pressed={theme === "light"} onClick={() => choose("light")} className={btn("light")}>
        <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden>
          <circle cx="7" cy="7" r="2.6" stroke="currentColor" strokeWidth="1.3" />
          <path d="M7 1.5v1.3M7 11.2v1.3M1.5 7h1.3M11.2 7h1.3M3.1 3.1l.9.9M10 10l.9.9M3.1 10.9l.9-.9M10 4l.9-.9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      </button>
      <button type="button" aria-label="Dark mode" aria-pressed={theme === "dark"} onClick={() => choose("dark")} className={btn("dark")}>
        <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden>
          <path d="M11.5 8.5A5 5 0 015.5 2.5a5 5 0 106 6z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
