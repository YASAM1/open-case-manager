import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import AiReadout from "@/components/AiReadout";
import GmailSyncButton from "@/components/GmailSyncButton";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { btnPrimary } from "@/components/ui";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/current-user";
import { formatDateTime } from "@/lib/format";
import { gmailConfig, readGmailToken } from "@/lib/gmail/token";

export const dynamic = "force-dynamic";

const preview = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > 140 ? `${t.slice(0, 140)}…` : t;
};

// Inbox: every email the firm has on file (synced from the Gmail demo label, sent from a matter, or logged by hand),
// newest first, each linked to its matter. Email text is untrusted data: the AI flag is display only (F116).
export default async function InboxPage() {
  const me = await requireUser();
  const token = await readGmailToken();
  const label = gmailConfig().label;

  const emails = db
    .select({
      id: schema.emailMessage.id,
      direction: schema.emailMessage.direction,
      fromAddress: schema.emailMessage.fromAddress,
      toAddress: schema.emailMessage.toAddress,
      subject: schema.emailMessage.subject,
      body: schema.emailMessage.body,
      sentAt: schema.emailMessage.sentAt,
      source: schema.emailMessage.source,
      aiSummary: schema.emailMessage.aiSummary,
      aiFlagged: schema.emailMessage.aiFlagged,
      aiFlagNote: schema.emailMessage.aiFlagNote,
      aiAnalyzedAt: schema.emailMessage.aiAnalyzedAt,
      matterId: schema.matter.id,
      matterName: schema.matter.name,
      matterNumber: schema.matter.number,
    })
    .from(schema.emailMessage)
    .leftJoin(schema.matter, eq(schema.emailMessage.matterId, schema.matter.id))
    .orderBy(desc(schema.emailMessage.sentAt))
    .all();

  const flagged = emails.filter((e) => e.aiFlagged).length;
  const subtitle = token
    ? `${emails.length} ${emails.length === 1 ? "email" : "emails"} · Gmail connected as ${token.email}, reading only the label “${label || "not set"}”`
    : `${emails.length} ${emails.length === 1 ? "email" : "emails"} · Gmail not connected`;

  return (
    <Panel title="Inbox">
      <Content>
        <PageHeader title="Inbox" subtitle={subtitle} />

        {!token && (
          <section aria-label="Connect Gmail" className="flex max-w-[720px] items-center justify-between gap-4 rounded-[12px] border border-line bg-card-soft p-[18px]">
            <p className="text-[13px] leading-5 text-body">
              Connect the firm Gmail to import emails into their matters. Only messages with one label are ever read.
              {me.role !== "admin" && " Ask an admin to connect it."}
            </p>
            {me.role === "admin" && <Link href="/settings/integrations" className={`${btnPrimary} shrink-0`}>Connect your email</Link>}
          </section>
        )}

        {token && me.role === "admin" && <GmailSyncButton />}

        {flagged > 0 && (
          <p className="text-[13px] leading-5 text-warn" data-inbox-flagged={flagged}>
            {flagged} {flagged === 1 ? "email contains" : "emails contain"} text aimed at an AI. It is shown as data only; nothing was done because of it.
          </p>
        )}

        {emails.length === 0 ? (
          <p className="border-t border-line pt-3 text-[13px] text-faint">
            No emails yet. {token ? "Click Sync to import the labeled emails." : "Emails also appear here when someone sends or logs one on a matter."}
          </p>
        ) : (
          <ul className="flex flex-col border-t border-line">
            {emails.map((e) => (
              <li key={e.id} className="flex flex-col gap-2 border-b border-line-soft py-[14px]" data-inbox-email={e.subject}>
                <div className="flex items-start justify-between gap-6">
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[14px] font-semibold leading-[18px] text-ink">{e.subject}</span>
                      {e.aiFlagged && <span className="shrink-0 rounded-[5px] bg-warn/10 px-[6px] py-px text-[11px] font-medium leading-[14px] text-warn">Flagged</span>}
                    </div>
                    <div className="text-[13px] leading-4 text-muted">
                      {e.direction === "inbound" ? `From ${e.fromAddress}` : `To ${e.toAddress}`}
                      {" · "}{e.source === "gmail" ? "Gmail" : "Logged by hand"}
                    </div>
                    <p className="text-[13px] leading-5 text-body">{preview(e.body)}</p>
                  </div>
                  <div className="flex w-[240px] shrink-0 flex-col items-end gap-1 text-right">
                    {e.matterId ? (
                      <>
                        <Link href={`/matters/${e.matterId}`} className="text-[13px] leading-4 text-ink hover:underline">{e.matterName}</Link>
                        <span className="font-mono text-[11px] leading-[14px] text-muted">{e.matterNumber}</span>
                      </>
                    ) : (
                      <span className="text-[13px] leading-4 text-faint">Not matched to a matter</span>
                    )}
                    <span className="font-mono text-[11px] leading-[14px] text-faint">{formatDateTime(e.sentAt)}</span>
                  </div>
                </div>
                {(e.aiAnalyzedAt || e.aiFlagged) && <AiReadout summary={e.aiSummary} flagged={!!e.aiFlagged} note={e.aiFlagNote} />}
              </li>
            ))}
          </ul>
        )}
      </Content>
    </Panel>
  );
}
