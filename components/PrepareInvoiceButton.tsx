"use client";

import { useState, useTransition } from "react";
import { prepareInvoice } from "@/lib/actions/invoices";
import { btnPrimary } from "./ui";

// F059: Prepare invoice from unbilled time (goes to the new draft invoice).
export default function PrepareInvoiceButton({ matterId, disabled }: { matterId: string; disabled?: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-3">
      {error && <span role="alert" className="text-[12px] text-danger">{error}</span>}
      <button type="button" className={btnPrimary} disabled={pending || disabled} onClick={() => start(async () => { const r = await prepareInvoice(matterId); if (r && !r.ok) setError(r.error); })}>
        {pending ? "Preparing…" : "Prepare invoice"}
      </button>
    </div>
  );
}
