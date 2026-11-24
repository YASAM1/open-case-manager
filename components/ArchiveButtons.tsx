"use client";

import { archiveLead } from "@/app/leads/actions";
import { archiveMatter } from "@/app/matters/actions";
import ConfirmDialog from "./ConfirmDialog";

export function ArchiveMatterButton({ id, label }: { id: string; label: string }) {
  return (
    <ConfirmDialog
      trigger="Archive"
      title="Archive this matter?"
      body={<><strong className="font-medium text-ink">{label}</strong> leaves the matters list and board. Nothing is deleted: you can view and restore it from Archive at any time.</>}
      confirmLabel="Archive matter"
      onConfirm={() => archiveMatter(id)}
    />
  );
}

export function ArchiveLeadButton({ id, label }: { id: string; label: string }) {
  return (
    <ConfirmDialog
      trigger="Archive"
      title="Archive this lead?"
      body={<><strong className="font-medium text-ink">{label}</strong> leaves the leads list. Nothing is deleted: you can view and restore it from Archive at any time.</>}
      confirmLabel="Archive lead"
      onConfirm={() => archiveLead(id)}
    />
  );
}
