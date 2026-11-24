import type { ReactNode } from "react";

// Paper v2 "Metrics strip" cell (dashboard, matter Billing tab).
export default function Metric({ label, value, sub, grow = 1, first = false, last = false }: { label: string; value: ReactNode; sub: ReactNode; grow?: number; first?: boolean; last?: boolean }) {
  return (
    <div style={{ flexGrow: grow }} className={`flex basis-0 flex-col gap-[6px] py-[18px] ${first ? "pr-5" : last ? "border-l border-line pl-5" : "border-l border-line px-5"}`} data-metric={label}>
      <span className="text-[12px] leading-4 text-muted">{label}</span>
      <span className="font-mono text-[30px] font-medium leading-9 tracking-[-0.03em] text-ink">{value}</span>
      <span className="text-[12px] leading-4 text-muted">{sub}</span>
    </div>
  );
}
