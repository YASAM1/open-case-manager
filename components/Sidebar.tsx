"use client";

import type { AiMeter } from "@/lib/ai/usage";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import SearchDialog from "./SearchDialog";
import UserMenu from "./UserMenu";
import {
  AdminIcon, AgentsIcon, BillingIcon, BoardIcon, CalendarIcon, DashboardIcon, FormsIcon, HomeIcon,
  InboxIcon, LeadsIcon, MarketingIcon, MattersIcon, PencilIcon, ReviewIcon, TasksIcon,
} from "./icons";

type Item = { href: string; label: string; icon: ReactNode; trailing?: ReactNode };

export type SidebarUser = { initials: string; label: string; role: "admin" | "attorney" | "paralegal" };
// F097: Paper sidebar footer "AI usage" card — firm AI spend this month vs the cap (from the AI usage log).
const spendLabel = (micros: number) => {
  const d = micros / 1e6;
  return d.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: d < 100 ? 2 : 0, maximumFractionDigits: d < 100 ? 2 : 0 });
};
const capLabel = (cents: number) => (cents >= 100_000 && cents % 100_000 === 0 ? `$${cents / 100_000}k`
  : (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents < 10_000 ? 2 : 0, maximumFractionDigits: cents < 10_000 ? 2 : 0 }));
function AiUsageMeter({ ai, isAdmin }: { ai: AiMeter; isAdmin: boolean }) {
  const pct = ai.pct > 0 && ai.pct < 1 ? "<1%" : `${Math.round(ai.pct)}%`;
  const over = ai.pct >= 80;
  const full = ai.pct >= 100;
  return (
    <div data-ai-meter className="flex flex-col gap-2 rounded-[10px] border border-line bg-card p-3" aria-label={`AI usage this month: ${spendLabel(ai.spentMicros)} of ${capLabel(ai.capCents)} cap`}>
      <div className="flex items-center gap-2">
        <span className="grow text-[12px] font-semibold leading-4 text-ink">AI usage · {ai.monthName}</span>
        <span className="font-mono text-[11px] leading-[14px] text-muted">{spendLabel(ai.spentMicros)}</span>
      </div>
      <div className="flex h-1 shrink-0 rounded-full bg-line" aria-hidden>
        <div className={`h-1 rounded-full ${over ? "bg-danger" : "bg-ink"}`} style={{ width: `${Math.min(100, ai.pct)}%` }} />
      </div>
      <span className={`text-[11px] leading-[14px] ${over ? "font-semibold text-danger" : "text-muted"}`}>
        {pct} of {capLabel(ai.capCents)} cap · {ai.daysLeft} {ai.daysLeft === 1 ? "day" : "days"} left
      </span>
      {/* F112: admins are alerted from 80%; at 100% AI pauses for everyone except admins. */}
      {over && isAdmin && (
        <p role="alert" data-ai-alert className="rounded-[6px] bg-danger-soft px-2 py-[6px] text-[11px] leading-[14px] text-danger">
          {full ? "Cap reached: AI is paused for everyone but admins." : "Over 80% of the AI cap."}{" "}
          <Link href="/admin?tab=ai" className="font-semibold underline">Review AI spend</Link>
        </p>
      )}
      {full && !isAdmin && <p data-ai-paused className="text-[11px] font-semibold leading-[14px] text-danger">AI paused: monthly limit reached</p>}
    </div>
  );
}

export type SidebarCounts = { leads?: number; review?: number; myOverdue?: number; waiting?: number };

function NavItem({ item, active }: { item: Item; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`flex h-[30px] shrink-0 items-center gap-[10px] rounded-[7px] px-2 ${active ? "bg-nav-active" : "hover:bg-nav-active/60"}`}
    >
      {item.icon}
      <span className={`grow text-[13px] leading-4 ${active ? "font-medium text-ink" : "text-body"}`}>{item.label}</span>
      {item.trailing}
    </Link>
  );
}

function Group({ title, items, pathname }: { title?: string; items: Item[]; pathname: string }) {
  return (
    <div className="flex flex-col gap-px">
      {title && (
        <div className="px-2 pb-[6px]">
          <span className="text-[12px] font-medium leading-4 text-muted">{title}</span>
        </div>
      )}
      {items.map((item) => (
        <NavItem
          key={item.href}
          item={item}
          active={item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(item.href + "/")}
        />
      ))}
    </div>
  );
}

const count = (n: number | undefined) =>
  n === undefined ? undefined : <span className="font-mono text-[11px] leading-[14px] text-muted">{n}</span>;

export default function Sidebar({ user, counts, ai }: { user: SidebarUser; counts: SidebarCounts; ai: AiMeter }) {
  const pathname = usePathname();

  const main: Item[] = [
    { href: "/", label: "Home", icon: <HomeIcon /> },
    { href: "/dashboard", label: "Dashboard", icon: <DashboardIcon /> },
    { href: "/inbox", label: "Inbox", icon: <InboxIcon /> },
    {
      href: "/tasks", label: "My tasks", icon: <TasksIcon />,
      trailing: counts.myOverdue ? <span className="font-mono text-[11px] font-semibold leading-[14px] text-danger" title="Overdue">{counts.myOverdue}</span> : undefined,
    },
    {
      href: "/review", label: "AI review", icon: <ReviewIcon />,
      // Paper v2: amber mono count for drafts waiting on a human.
      trailing: counts.review ? <span className="font-mono text-[11px] font-semibold leading-[14px] text-warn">{counts.review}</span> : undefined,
    },
    {
      href: "/agents-people", label: "Agents and People", icon: <AgentsIcon />, // F113: amber count = waiting on a human
      trailing: counts.waiting ? <span className="font-mono text-[11px] font-semibold leading-[14px] text-warn">{counts.waiting}</span> : undefined,
    },
  ];
  const practice: Item[] = [
    { href: "/board", label: "Board", icon: <BoardIcon /> },
    { href: "/matters", label: "Matters", icon: <MattersIcon /> },
    { href: "/leads", label: "Leads", icon: <LeadsIcon />, trailing: count(counts.leads) },
    { href: "/calendar", label: "Calendar", icon: <CalendarIcon /> },
    { href: "/forms", label: "Forms", icon: <FormsIcon /> },
  ];
  const firm: Item[] = [
    { href: "/invoices", label: "Billing", icon: <BillingIcon /> }, // invoices (F061)
    { href: "/marketing", label: "Marketing", icon: <MarketingIcon /> },
    // F092: the Admin panel is for admins only, so the nav item is hidden from everyone else.
    ...(user.role === "admin" ? [{
      href: "/admin",
      label: "Admin",
      icon: <AdminIcon />,
      trailing: (
        <span className="rounded-[5px] border border-line px-[6px] py-px text-[11px] leading-[14px] text-muted">Admins</span>
      ),
    }] : []),
  ];

  return (
    <aside className="flex w-[228px] shrink-0 flex-col gap-[22px] pb-2 pl-[14px] pr-3 pt-3">
      <div className="flex h-8 shrink-0 items-center gap-2 px-1">
        <div className="flex size-[22px] shrink-0 items-center justify-center rounded-[6px] bg-ink">
          <span className="font-serif text-[13px] font-semibold leading-4 text-ground">M</span>
        </div>
        <span className="grow text-[14px] font-semibold leading-[18px] text-ink">Masai &amp; Masai</span>
        <SearchDialog />
        <div className="flex size-[26px] shrink-0 items-center justify-center rounded-[7px] border border-line bg-panel">
          <PencilIcon />
        </div>
      </div>

      <Group items={main} pathname={pathname} />
      <Group title="Practice" items={practice} pathname={pathname} />
      <Group title="Firm" items={firm} pathname={pathname} />

      <div className="flex grow flex-col justify-end gap-3">
        <AiUsageMeter ai={ai} isAdmin={user.role === "admin"} />
        <UserMenu initials={user.initials} label={user.label} isAdmin={user.role === "admin"} />
      </div>
    </aside>
  );
}
