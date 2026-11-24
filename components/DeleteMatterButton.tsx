"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import { btnDanger } from "./ui";

// Admin-only permanent delete for an archived matter (F021). Calls the DELETE endpoint.
export default function DeleteMatterButton({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <ConfirmDialog
        trigger="Delete permanently"
        triggerClassName={btnDanger}
        confirmClassName={btnDanger}
        title="Permanently delete this matter?"
        body={
          <>
            <strong className="font-medium text-ink">{label}</strong> and its client links, related-people links and key dates
            will be removed for good. This can&apos;t be undone. The audit log keeps a record that it was deleted.
          </>
        }
        confirmLabel="Delete permanently"
        onConfirm={async () => {
          const res = await fetch(`/api/matters/${id}`, { method: "DELETE" });
          if (res.ok) {
            router.push("/archive");
            router.refresh();
          } else {
            setError((await res.json().catch(() => ({}))).error ?? "Couldn't delete this matter.");
          }
        }}
      />
      {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
    </div>
  );
}
