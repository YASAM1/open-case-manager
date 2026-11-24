import type { LeadStatus } from "@/lib/domain";

// Dot colors stay inside the v2 palette: evergreen for progress, amber for waiting, faint for closed.
const DOT: Record<LeadStatus, string> = {
  New: "#B7791F",
  Contacted: "#6F6E69",
  Qualified: "#1E5B47",
  Engaged: "#1E5B47",
  Declined: "#C9C8C3",
};

export function StatusPill({ status }: { status: LeadStatus }) {
  return (
    <span className="inline-flex h-6 items-center gap-[6px] rounded-full border border-line px-[9px] text-[12px] leading-4 text-body">
      <span className="size-[6px] rounded-full" style={{ backgroundColor: DOT[status] }} aria-hidden />
      {status}
    </span>
  );
}
