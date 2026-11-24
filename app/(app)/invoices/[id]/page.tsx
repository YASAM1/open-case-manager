import Link from "next/link";
import { notFound } from "next/navigation";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { InvoiceStatusPill } from "@/components/StatusPill";
import { btnSecondary } from "@/components/ui";
import { requireUser } from "@/lib/current-user";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { getInvoice } from "@/lib/invoices";
import SendInvoiceDialog from "@/components/SendInvoiceDialog";
import { sendInvoice } from "@/lib/actions/invoices";
import { readGmailToken } from "@/lib/gmail/token";

export const dynamic = "force-dynamic";

// One invoice (F059): status, totals and the PDF preview. Attorneys and admins only.
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(["admin", "attorney"]);
  const { id } = await params;
  const v = getInvoice(id);
  if (!v) notFound();
  const { invoice: inv, matter: m, lines, client } = v;
  const hoursTotal = lines.reduce((n, l) => n + l.tenths, 0);
  const gmail = await readGmailToken();

  return (
    <Panel
      title={<>
        <Link href="/invoices" className="font-normal text-muted hover:text-ink">Invoices</Link>
        <span className="font-normal text-muted">  /  </span>{inv.number}
      </>}
      actions={
        <div className="flex gap-2">
          <a href={`/invoices/${inv.id}/pdf?download=1`} className={btnSecondary}>Download PDF</a>
          {inv.status === "draft" && (
            <SendInvoiceDialog
              action={sendInvoice.bind(null, inv.id)}
              defaultTo={client.email ?? ""}
              defaultSubject={`Invoice ${inv.number} from ${v.firm.name}`}
              defaultBody={`Dear ${client.name},\n\nPlease find attached invoice ${inv.number} for ${m.name}, for ${formatMoney(inv.totalCents)}, due ${formatDate(inv.dueOn)}.\n\nThank you,\n${v.firm.name}`}
              fileName={`${inv.number} ${m.number}.pdf`}
              connectedAs={gmail?.email ?? null}
            />
          )}
        </div>
      }
    >
      <Content>
        <PageHeader
          title={<span className="flex items-center gap-3">{inv.number} <InvoiceStatusPill status={inv.status} /></span>}
          subtitle={<>
            <Link href={`/matters/${m.id}?tab=billing`} className="hover:underline">{m.number} · {m.name}</Link>
            {` · ${client.name} · ${lines.length} ${lines.length === 1 ? "entry" : "entries"} · ${(hoursTotal / 10).toFixed(1)} h · ${formatMoney(inv.totalCents)}`}
            {` · issued ${formatDate(inv.issuedOn)}, due ${formatDate(inv.dueOn)}`}
            {inv.sentAt && ` · sent to ${inv.sentTo} on ${formatDateTime(inv.sentAt)}`}
          </>}
        />
        {inv.status === "draft" && (
          <div role="status" className="flex items-center gap-[10px] rounded-[10px] bg-note px-[14px] py-3 text-[13px] text-ink">
            <span className="size-[7px] shrink-0 rounded-full bg-warn" aria-hidden />
            <span><strong className="font-semibold">Draft.</strong> Check the preview. Nothing has been sent; the time entries on it are marked as on this draft invoice.</span>
          </div>
        )}
        <iframe title={`Invoice ${inv.number} preview`} src={`/invoices/${inv.id}/pdf`} className="h-[860px] w-full max-w-[920px] rounded-[8px] border border-line bg-panel" />
      </Content>
    </Panel>
  );
}
