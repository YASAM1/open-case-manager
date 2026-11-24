"use client";

import { useActionState } from "react";
import type { ConvertState } from "@/lib/actions/leads";
import { btnPrimary } from "./ui";

type Action = (prev: ConvertState, fd: FormData) => Promise<ConvertState>;

// F034/F037: disabled with the reason until the conflict check allows opening.
export default function ConvertLeadButton({ action, blockedReason }: { action: Action; blockedReason: string | null }) {
  const [state, formAction, pending] = useActionState<ConvertState, FormData>(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <button type="submit" className={`${btnPrimary} shrink-0 whitespace-nowrap`} disabled={!!blockedReason || pending} aria-describedby={blockedReason ? "convert-blocked" : undefined}>
          {pending ? "Converting…" : "Convert to matter"}
        </button>
        {blockedReason && <span id="convert-blocked" role="status" className="text-[13px] leading-[19px] text-warn">{blockedReason}</span>}
      </div>
      {state.error && <p role="alert" className="text-[12px] text-danger">{state.error}</p>}
    </form>
  );
}
