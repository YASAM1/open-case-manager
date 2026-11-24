import type { ReactNode } from "react";
import ThemeToggle from "./ThemeToggle";

// The inset white panel with its 48px top bar (Paper v2: "Panel" + "Top bar").
export function Panel({ title, actions, children }: { title: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 grow flex-col overflow-clip rounded-[12px] border border-line bg-panel">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-5">
        <div className="min-w-0 grow truncate text-[13px] font-medium leading-4 text-ink">{title}</div>
        <ThemeToggle />
        {actions}
      </div>
      {/* relative: keeps absolutely positioned children (e.g. sr-only labels) inside the scroll area, so the page itself never scrolls */}
      <div className="relative flex min-h-0 grow flex-col overflow-y-auto">{children}</div>
    </div>
  );
}

// Page content area (Paper v2: "Content" — 40px top, 56px sides, 32px gap).
export function Content({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-8 px-14 pb-12 pt-10">{children}</div>;
}

// Page header (Paper v2: 24/600 title, 14px muted subtitle, actions aligned to the bottom).
export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex items-end gap-3">
      <div className="flex min-w-0 grow flex-col gap-[6px]">
        <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">{title}</h1>
        {subtitle && <p className="text-[14px] leading-[18px] text-muted">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}
