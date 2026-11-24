import DisconnectGmailButton from "@/components/DisconnectGmailButton";
import GmailSyncButton from "@/components/GmailSyncButton";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { btnPrimary } from "@/components/ui";
import { requireUser } from "@/lib/current-user";
import { formatDateTime } from "@/lib/format";
import { gmailConfig, readGmailToken } from "@/lib/gmail/token";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  config: "Google sign-in isn't set up yet: add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI and GMAIL_DEMO_LABEL to .env.",
  denied: "Google sign-in was cancelled, so Gmail wasn't connected.",
  state: "That sign-in link expired or didn't match. Click Connect Gmail again.",
  exchange: "Google didn't accept the sign-in. Click Connect Gmail again.",
  no_refresh: "Google didn't grant offline access. Click Connect Gmail again and allow access.",
  profile: "Connected, but the Gmail address couldn't be read. Try again.",
};

// F052: connect the firm Gmail (admin only). Sync reads only the demo label (F053).
export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ error?: string; connected?: string }> }) {
  await requireUser(["admin"]);
  const q = await searchParams;
  const cfg = gmailConfig();
  const token = await readGmailToken();

  return (
    <Panel title="Integrations">
      <Content>
        <PageHeader title="Integrations" subtitle="Connections to outside services. Only admins can change them, and every change is in the audit log." />
        {q.error && ERRORS[q.error] && <p role="alert" className="max-w-[720px] rounded-[10px] bg-danger/10 px-[14px] py-3 text-[13px] text-danger">{ERRORS[q.error]}</p>}
        <section aria-label="Gmail" className="flex max-w-[720px] flex-col gap-4 rounded-[12px] border border-line bg-card-soft p-[18px]">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-[14px] font-semibold leading-[18px] text-ink">Gmail</h2>
              <p className="text-[13px] leading-5 text-body">
                Imports only messages with the label <strong className="font-semibold">“{cfg.label || "not set"}”</strong> and links them to the matching client. Messages outside that label are never fetched. Emails are sent only when someone clicks Send.
              </p>
            </div>
            {token ? <div className="shrink-0"><DisconnectGmailButton email={token.email} /></div> : <a href="/api/integrations/gmail/connect" className={`${btnPrimary} shrink-0`}>Connect Gmail</a>}
          </div>
          <div className="flex items-center gap-2 border-t border-line pt-3 text-[13px] leading-4">
            <span className={`size-[7px] rounded-full ${token ? "bg-primary" : "bg-faint"}`} aria-hidden />
            {token
              ? <span data-gmail-status="connected"><span className="font-medium text-ink">Connected as {token.email}</span><span className="text-muted"> · by {token.connectedBy} on {formatDateTime(new Date(token.connectedAt))}</span></span>
              : <span data-gmail-status="disconnected" className="text-muted">Not connected{q.connected ? "" : " · emails can still be logged by hand on a matter"}</span>}
          </div>
          {token && <div className="border-t border-line pt-3"><GmailSyncButton /></div>}
        </section>
      </Content>
    </Panel>
  );
}
