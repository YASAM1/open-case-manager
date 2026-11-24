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

// Invoice status (F059-F061), same pill style.
const INVOICE_DOT = { draft: "#B7791F", sent: "#4F6D8A", paid: "#1E5B47" } as const;
const INVOICE_LABEL = { draft: "Draft", sent: "Sent", paid: "Paid" } as const;
export function InvoiceStatusPill({ status }: { status: keyof typeof INVOICE_DOT }) {
  return (
    <span data-invoice-status={status} className="inline-flex h-6 items-center gap-[6px] rounded-full border border-line px-[9px] text-[12px] leading-4 text-body">
      <span className="size-[6px] rounded-full" style={{ backgroundColor: INVOICE_DOT[status] }} aria-hidden />
      {INVOICE_LABEL[status]}
    </span>
  );
}

// Form request status (F068-F070): Sent → Opened → Started → Completed.
const REQUEST_DOT = { sent: "#6F6E69", opened: "#4F6D8A", started: "#B7791F", completed: "#1E5B47" } as const;
const REQUEST_LABEL = { sent: "Sent", opened: "Opened", started: "Started", completed: "Completed" } as const;
export function RequestStatusPill({ status }: { status: keyof typeof REQUEST_DOT }) {
  return (
    <span data-request-status={status} className="inline-flex h-6 items-center gap-[6px] rounded-full border border-line px-[9px] text-[12px] leading-4 text-body">
      <span className="size-[6px] rounded-full" style={{ backgroundColor: REQUEST_DOT[status] }} aria-hidden />
      {REQUEST_LABEL[status]}
    </span>
  );
}
