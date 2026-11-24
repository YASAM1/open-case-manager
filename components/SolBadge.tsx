import type { SolBadge as Badge } from "@/lib/sol";

// F125: pill styled like the board's overdue pill (danger) or the v2 amber note (warn).
export default function SolBadge({ badge }: { badge: Badge | null }) {
  if (!badge) return null;
  return (
    <span
      data-sol-badge={badge.kind}
      className={`inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-full px-[7px] text-[11px] font-semibold leading-[14px] ${badge.tone === "danger" ? "bg-danger-soft text-danger" : "bg-note text-warn"}`}
    >
      {badge.label}
    </span>
  );
}
