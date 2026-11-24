"use client";

import { disconnectGmail } from "@/lib/actions/integrations";
import ConfirmDialog from "./ConfirmDialog";
import { btnDanger } from "./ui";

// On-page confirmation before disconnecting Gmail (no browser pop-ups — CLAUDE.md rule 6).
export default function DisconnectGmailButton({ email }: { email: string }) {
  return (
    <ConfirmDialog
      trigger="Disconnect"
      title="Disconnect Gmail?"
      body={<>The app stops syncing and sending through <strong>{email}</strong>, and Google revokes its access. Emails already on matters stay. You can still log emails by hand.</>}
      confirmLabel="Disconnect"
      confirmClassName={btnDanger}
      onConfirm={disconnectGmail}
    />
  );
}
