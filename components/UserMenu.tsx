"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/lib/actions/auth";
import { GearIcon } from "./icons";

// Sidebar footer user row (Paper v2 layout) that opens a small on-page menu with Sign out (F019).
export default function UserMenu({ initials, label, isAdmin }: { initials: string; label: string; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      {open && (
        <div role="menu" className="absolute bottom-[calc(100%+6px)] left-0 right-0 rounded-[10px] border border-line bg-panel p-1 shadow-[0_1px_2px_#1A1A190A,0_10px_30px_#1A1A190D]">
          {isAdmin && (
            <Link href="/settings/users" role="menuitem" onClick={() => setOpen(false)} className="flex h-[30px] w-full items-center rounded-[7px] px-2 text-[13px] leading-4 text-body hover:bg-nav-active">
              Users
            </Link>
          )}
          {isAdmin && (
            <Link href="/settings/workflows" role="menuitem" onClick={() => setOpen(false)} className="flex h-[30px] w-full items-center rounded-[7px] px-2 text-[13px] leading-4 text-body hover:bg-nav-active">
              Workflows
            </Link>
          )}
          {isAdmin && (
            <Link href="/settings/templates" role="menuitem" onClick={() => setOpen(false)} className="flex h-[30px] w-full items-center rounded-[7px] px-2 text-[13px] leading-4 text-body hover:bg-nav-active">
              Templates
            </Link>
          )}
          {isAdmin && (
            <Link href="/settings/referral-sources" role="menuitem" onClick={() => setOpen(false)} className="flex h-[30px] w-full items-center rounded-[7px] px-2 text-[13px] leading-4 text-body hover:bg-nav-active">
              Referral sources
            </Link>
          )}
          {isAdmin && (
            <Link href="/settings/audit" role="menuitem" onClick={() => setOpen(false)} className="flex h-[30px] w-full items-center rounded-[7px] px-2 text-[13px] leading-4 text-body hover:bg-nav-active">
              Audit log
            </Link>
          )}
          {isAdmin && (
            <Link href="/settings/integrations" role="menuitem" onClick={() => setOpen(false)} className="flex h-[30px] w-full items-center rounded-[7px] px-2 text-[13px] leading-4 text-body hover:bg-nav-active">
              Integrations
            </Link>
          )}
          {isAdmin && (
            <Link href="/settings/data" role="menuitem" onClick={() => setOpen(false)} className="flex h-[30px] w-full items-center rounded-[7px] px-2 text-[13px] leading-4 text-body hover:bg-nav-active">
              Data
            </Link>
          )}
          <form action={signOut}>
            <button type="submit" role="menuitem" className="flex h-[30px] w-full items-center rounded-[7px] px-2 text-left text-[13px] leading-4 text-body hover:bg-nav-active">
              Sign out
            </button>
          </form>
        </div>
      )}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label} — account menu`}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 rounded-[7px] px-1 py-[2px] text-left hover:bg-nav-active/60"
      >
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary">
          <span className="text-[10px] font-semibold leading-3 text-white">{initials}</span>
        </span>
        <span className="grow text-[13px] leading-4 text-body">{label}</span>
        <GearIcon />
      </button>
    </div>
  );
}
