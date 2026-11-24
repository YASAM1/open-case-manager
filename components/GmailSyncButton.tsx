"use client";

import { useActionState } from "react";
import { syncGmail, type SyncState } from "@/lib/actions/integrations";
import { btnSecondary } from "./ui";

// F053: Sync button with an on-page result line.
export default function GmailSyncButton() {
  const [state, action, pending] = useActionState<SyncState, FormData>(syncGmail, {});
  return (
    <form action={action} className="flex items-center gap-3">
      <button type="submit" className={`${btnSecondary} shrink-0`} disabled={pending}>{pending ? "Syncing…" : "Sync"}</button>
      {state.message && <p role="status" className="text-[13px] leading-4 text-ink">{state.message}</p>}
      {state.error && <p role="alert" className="text-[13px] leading-4 text-danger">{state.error}</p>}
    </form>
  );
}
