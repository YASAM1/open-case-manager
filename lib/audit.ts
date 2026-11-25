import { db, schema } from "@/db";
import type { CurrentUser } from "@/lib/current-user";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type AuditAction = "create" | "update" | "archive" | "restore" | "delete" | "download" | "send" | "create_anyway" | "export" | "import";

// Writes one audit_log row. Pass the transaction so the row commits with the change.
export function audit(
  tx: Tx | typeof db,
  who: CurrentUser,
  action: AuditAction,
  entityType: "matter" | "lead" | "contact" | "matter_person" | "conflict_check" | "referral_source" | "intake_form" | "note" | "document" | "integration" | "time_entry" | "invoice" | "form_request" | "template" | "workflow" | "ad_spend" | "user" | "setting" | "firm",
  entityId: string,
  summary: string,
) {
  tx.insert(schema.auditLog).values({ userId: who.id, userName: who.name, action, entityType, entityId, summary }).run();
}
