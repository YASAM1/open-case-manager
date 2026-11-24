"use client";

import { markInvoicePaid } from "@/lib/actions/invoices";
import ConfirmDialog from "./ConfirmDialog";

// F061: on-page confirmation before recording a payment by hand.
export default function MarkPaidButton({ invoiceId, label }: { invoiceId: string; label: string }) {
  return (
    <ConfirmDialog
      trigger="Mark as paid"
      triggerClassName="inline-flex h-7 items-center rounded-[7px] border border-line bg-panel px-[10px] text-[12px] font-medium text-ink hover:bg-ground"
      title="Mark this invoice as paid?"
      body={<>Records that <strong>{label}</strong> has been paid in full. Use this after the payment has arrived. The change is in the audit log.</>}
      confirmLabel="Mark as paid"
      onConfirm={() => markInvoicePaid(invoiceId)}
    />
  );
}
