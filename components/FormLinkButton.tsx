"use client";

import { useState, useTransition } from "react";
import { getFormLink } from "@/lib/actions/forms";
import { btnSecondary, inputCls } from "./ui";

// F064: Get link → shows the full public URL with a Copy button.
export default function FormLinkButton({ formId, existingPath }: { formId: string; existingPath: string | null }) {
  const [path, setPath] = useState(existingPath);
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const url = path ? `${typeof window === "undefined" ? "" : window.location.origin}${path}` : "";

  if (!shown) {
    return (
      <button
        type="button"
        className={btnSecondary}
        disabled={pending}
        onClick={() => start(async () => {
          const res = await getFormLink(formId);
          if (res.ok) { setPath(res.path); setShown(true); } else setError(res.error);
        })}
      >
        {pending ? "Getting link…" : "Get link"}
        {error && <span role="alert" className="text-danger"> {error}</span>}
      </button>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <label className="sr-only" htmlFor={`link-${formId}`}>Public link</label>
      <input id={`link-${formId}`} readOnly value={url} onFocus={(e) => e.target.select()} className={`${inputCls} h-8 w-[360px] font-mono text-[12px]`} data-public-link />
      <button
        type="button"
        className={btnSecondary}
        onClick={async () => {
          try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
