import Link from "next/link";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { listAuditLog } from "@/lib/audit-log";
import { requireUser } from "@/lib/current-user";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "min-h-12 border-b border-line-soft py-[10px] pr-4 align-top text-[13px] leading-[18px] text-ink";

const ACTION_LABEL: Record<string, string> = {
  create: "Created", update: "Edited", archive: "Archived", restore: "Restored", delete: "Deleted",
  download: "Downloaded", send: "Sent", create_anyway: "Override", export: "Exported", import: "Imported",
};

// Audit log (F022): who did what, to which record, and when. Admins only.
export default async function AuditPage() {
  await requireUser(["admin"]);
  const rows = listAuditLog();

  return (
    <Panel title="Audit log">
      <Content>
        <PageHeader title="Audit log" subtitle={`Latest ${rows.length} changes · create, edit, archive, restore, delete, download, send, export and import`} />
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={`${th} w-[170px]`}>When</th>
              <th className={`${th} w-[130px]`}>Who</th>
              <th className={`${th} w-[110px]`}>Action</th>
              <th className={th}>What</th>
              <th className={`${th} w-[300px]`}>Record</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} data-action={r.action}>
                <td className={`${td} whitespace-nowrap font-mono text-[12px] text-muted`}>{formatDateTime(r.at)}</td>
                <td className={td}>{r.userName}</td>
                <td className={td}>
                  <span className="inline-flex h-6 items-center rounded-full border border-line px-[9px] text-[12px] leading-4 text-body">
                    {ACTION_LABEL[r.action] ?? r.action}
                  </span>
                </td>
                <td className={`${td} text-body`}>{r.summary}</td>
                <td className={td}>
                  {r.record.href ? (
                    <Link href={r.record.href} className="hover:underline">{r.record.label}</Link>
                  ) : (
                    <span className="text-faint">{r.record.label}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Content>
    </Panel>
  );
}
